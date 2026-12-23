import { TextField } from './index';

/** Whole rupees. `value` is the typed digits. */
export function MoneyInput({ label, value, onChange, error }: { label: string; value: string; onChange: (digits: string) => void; error?: string }) {
  return <TextField label={label} prefix="Rs." value={value} onChangeText={(v) => onChange(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={10} error={error} />;
}
