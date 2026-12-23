import Link from 'next/link';
import { dateTime } from '@/lib/format';
import { Sheet, btn } from './ui';

export interface Thread {
  messages: { id: string; body: string; createdAt: string; sender: { fullName: string } }[];
}

/** Private messages. Reading them is logged, so staff open them on purpose. */
export function Messages({ thread, href, between }: { thread: Thread | null; href: string; between: string }) {
  return (
    <Sheet title="Messages">
      {!thread ? (
        <div className="space-y-3 px-5 py-4 text-[15px]">
          <p className="text-ink-muted">Private between {between}. Opening them is recorded in the audit log.</p>
          <Link href={href} prefetch={false} className={btn.secondary}>
            Read messages
          </Link>
        </div>
      ) : thread.messages.length === 0 ? (
        <p className="px-5 py-4 text-[15px] text-ink-muted">They have not written to each other.</p>
      ) : (
        <ol className="max-h-96 divide-y divide-rule overflow-y-auto">
          {thread.messages.map((m) => (
            <li key={m.id} className="px-5 py-2.5 text-[15px]">
              <span className="font-semibold">{m.sender.fullName}</span> <span className="text-[13px] text-ink-muted">{dateTime(m.createdAt)}</span>
              <p className="whitespace-pre-line">{m.body}</p>
            </li>
          ))}
        </ol>
      )}
    </Sheet>
  );
}
