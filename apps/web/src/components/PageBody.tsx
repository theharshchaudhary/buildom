import { pageBlocks } from '@buildom/shared';

/** A page staff wrote, with its headings and bullets. */
export function PageBody({ body }: { body: string }) {
  return (
    <div className="space-y-3 text-[16px] leading-relaxed">
      {pageBlocks(body).map((b, i) =>
        b.kind === 'heading' ? (
          <h2 key={i} className="pt-3 text-[19px] font-semibold">
            {b.text}
          </h2>
        ) : b.kind === 'bullet' ? (
          <p key={i} className="relative pl-5 before:absolute before:left-1 before:content-['•']">
            {b.text}
          </p>
        ) : (
          <p key={i} className="whitespace-pre-line">
            {b.text}
          </p>
        ),
      )}
    </div>
  );
}
