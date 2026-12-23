import { Injectable } from '@nestjs/common';
import { GATEWAYS, GATEWAY_DEFS, type Gateway } from '@buildom/shared';
import { createHmac } from 'node:crypto';
import { config } from '../config';
import { PrismaService } from '../common/prisma.service';
import { nextService, openService, viewService, type LoadedService, type StoredService } from '../common/secrets';

const CACHE_MS = 30_000;
const TIMEOUT_MS = 15_000;

const ESEWA = {
  test: { form: 'https://rc-epay.esewa.com.np/api/epay/main/v2/form', status: 'https://rc.esewa.com.np/api/epay/transaction/status/' },
  live: { form: 'https://epay.esewa.com.np/api/epay/main/v2/form', status: 'https://esewa.com.np/api/epay/transaction/status/' },
};
const KHALTI = { test: 'https://dev.khalti.com/api/v2/', live: 'https://khalti.com/api/v2/' };

/**
 * PAID: the provider has the money. WAITING: the provider is still working on it.
 * NONE: it does not know of a payment (yet). FAILED: cancelled or expired. REFUNDED: sent back by the provider.
 */
export interface Outcome {
  state: 'PAID' | 'WAITING' | 'NONE' | 'FAILED' | 'REFUNDED';
  reference?: string;
}
interface PaymentRow {
  id: string;
  gateway: string;
  test: boolean;
  amount: number;
  providerRef: string | null;
}

/** eSewa and Khalti: merchant details from the admin panel, and the calls to their servers. */
@Injectable()
export class GatewaysService {
  private cache: { at: number; value: Record<Gateway, LoadedService> } | null = null;
  constructor(private readonly prisma: PrismaService) {}

  // ---------- settings ----------

  private async load() {
    if (this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.value;
    const rows = await this.prisma.appSetting.findMany({ where: { key: { startsWith: 'gateway.' } } });
    const byKey = new Map(rows.map((r) => [r.key, r.value]));
    const value = Object.fromEntries(GATEWAYS.map((g) => [g, openService(GATEWAY_DEFS[g].fields, byKey.get(`gateway.${g}`) as StoredService | undefined)])) as Record<Gateway, LoadedService>;
    this.cache = { at: Date.now(), value };
    return value;
  }

  /** For the panel, without secrets. */
  async view() {
    const all = await this.load();
    return Object.fromEntries(GATEWAYS.map((g) => [g, viewService(GATEWAY_DEFS[g].fields, all[g])]));
  }

  async save(gateway: Gateway, input: { enabled: boolean; values: Record<string, string> }, staffId: string) {
    const key = `gateway.${gateway}`;
    const old = ((await this.prisma.appSetting.findUnique({ where: { key } }))?.value ?? undefined) as StoredService | undefined;
    const { next } = nextService(GATEWAY_DEFS[gateway].fields, old, input);
    const value = next as object;
    await this.prisma.appSetting.upsert({ where: { key }, create: { key, value, updatedById: staffId }, update: { value, updatedById: staffId } });
    this.cache = null;
    return { was: old?.enabled ?? false, now: next.enabled, mode: next.values.mode ?? 'test' };
  }

  async available(): Promise<{ key: Gateway; test: boolean }[]> {
    const all = await this.load();
    return GATEWAYS.filter((g) => all[g].enabled && all[g].ready).map((key) => ({ key, test: all[key].values.mode !== 'live' }));
  }

  // ---------- talking to the providers ----------

  /** Khalti makes a payment page for each payment. eSewa takes a signed form instead (esewaForm). */
  async khaltiStart(p: PaymentRow, urls: { site: string; back: string }, name: string): Promise<{ pidx: string; url: string }> {
    const { status, data } = await this.khalti(p.test, 'epayment/initiate/', {
      return_url: urls.back, website_url: urls.site, amount: p.amount * 100, purchase_order_id: p.id, purchase_order_name: name,
    });
    const pidx = data.pidx;
    const url = data.payment_url;
    if (status !== 200 || typeof pidx !== 'string' || typeof url !== 'string' || !/^https?:\/\//.test(url)) {
      throw new Error(`Khalti answered HTTP ${status}: ${JSON.stringify(data).slice(0, 200)}`);
    }
    return { pidx, url };
  }

  async esewaForm(p: PaymentRow, back: string): Promise<{ action: string; fields: Record<string, string> }> {
    const { productCode, secretKey } = (await this.load()).ESEWA.values;
    const total = String(p.amount);
    const signature = createHmac('sha256', secretKey).update(`total_amount=${total},transaction_uuid=${p.id},product_code=${productCode}`).digest('base64');
    return {
      action: config.esewaUrl ? `${config.esewaUrl}/form` : ESEWA[p.test ? 'test' : 'live'].form,
      fields: {
        amount: total, tax_amount: '0', product_service_charge: '0', product_delivery_charge: '0', total_amount: total,
        transaction_uuid: p.id, product_code: productCode, success_url: back, failure_url: back,
        signed_field_names: 'total_amount,transaction_uuid,product_code', signature,
      },
    };
  }

  /** Asks the provider's own server. What the phone or the return page says is never trusted. Throws when there is no clear answer. */
  async check(p: PaymentRow): Promise<Outcome> {
    return p.gateway === 'KHALTI' ? this.checkKhalti(p) : this.checkEsewa(p);
  }

  private async checkKhalti(p: PaymentRow): Promise<Outcome> {
    if (!p.providerRef) return { state: 'NONE' };
    const { data } = await this.khalti(p.test, 'epayment/lookup/', { pidx: p.providerRef });
    switch (data.status) {
      case 'Completed':
        if (data.total_amount !== p.amount * 100) throw new Error(`Khalti reports ${data.total_amount} paisa for a payment of Rs ${p.amount}.`);
        return { state: 'PAID', reference: String(data.transaction_id ?? '') };
      case 'Pending':
        return { state: 'WAITING' };
      case 'Initiated':
        return { state: 'NONE' };
      case 'Refunded':
        return { state: 'REFUNDED' };
      case 'Expired':
      case 'User canceled':
        return { state: 'FAILED' };
      default:
        throw new Error(`Khalti: ${JSON.stringify(data).slice(0, 200)}`);
    }
  }

  private async checkEsewa(p: PaymentRow): Promise<Outcome> {
    const { productCode } = (await this.load()).ESEWA.values;
    const base = config.esewaUrl ? `${config.esewaUrl}/status/` : ESEWA[p.test ? 'test' : 'live'].status;
    const res = await fetch(`${base}?${new URLSearchParams({ product_code: productCode, total_amount: String(p.amount), transaction_uuid: p.id })}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    const data = ((await res.json().catch(() => null)) ?? {}) as { status?: string; ref_id?: string | null; total_amount?: number | string; transaction_uuid?: string };
    switch (data.status) {
      case 'COMPLETE':
        if (data.transaction_uuid !== p.id || Number(String(data.total_amount).replace(/,/g, '')) !== p.amount) throw new Error(`eSewa reports another payment: ${JSON.stringify(data).slice(0, 200)}`);
        return { state: 'PAID', reference: data.ref_id ?? undefined };
      case 'PENDING':
      case 'AMBIGUOUS':
        return { state: 'WAITING' };
      case 'NOT_FOUND':
        return { state: 'NONE' };
      case 'CANCELED':
        return { state: 'FAILED' };
      case 'FULL_REFUND':
        return { state: 'REFUNDED' };
      default:
        throw new Error(`eSewa answered HTTP ${res.status}: ${JSON.stringify(data).slice(0, 200)}`);
    }
  }

  private async khalti(test: boolean, path: string, body: object) {
    const { secretKey } = (await this.load()).KHALTI.values;
    const res = await fetch(`${config.khaltiUrl ? `${config.khaltiUrl}/` : KHALTI[test ? 'test' : 'live']}${path}`, {
      method: 'POST',
      headers: { Authorization: `Key ${secretKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return { status: res.status, data: ((await res.json().catch(() => null)) ?? {}) as Record<string, unknown> };
  }
}
