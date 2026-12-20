// Shows text typed in the portal. It is never treated as HTML: the only formatting is
// **bold**, and a blank line between paragraphs.
import { splitParagraphs } from "./contentHelpers";

export const Inline = ({ text }: { text: string }) => (
  <>
    {/* Splitting on the ** pairs leaves the bold parts at the odd positions. */}
    {text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 === 1 ? <strong key={i}>{part}</strong> : part))}
  </>
);

export const Paragraphs = ({ text, className }: { text: string; className?: string }) => (
  <>
    {splitParagraphs(text).map((paragraph, i) => (
      <p key={i} className={className}>
        <Inline text={paragraph} />
      </p>
    ))}
  </>
);
