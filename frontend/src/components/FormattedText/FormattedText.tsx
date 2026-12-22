// Shows text with the simple formatting marks from utils/formatText.ts (announcements).
// Everything is built as React elements, so typed text can never become HTML.
import "./formattedText.scss";
import { Fragment } from "react";
import { parseBlocks, parseInline } from "../../utils/formatText";

const InlineText = ({ text }: { text: string }) => (
  <>
    {parseInline(text).map((part, i) => {
      if (part.type === "bold") return <strong key={i}>{part.text}</strong>;
      if (part.type === "italic") return <em key={i}>{part.text}</em>;
      if (part.type === "link") {
        // Links to other websites open in a new tab, so the reader keeps the announcement.
        const external = /^https?:/i.test(part.href);
        return (
          <a key={i} href={part.href} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
            {part.text}
          </a>
        );
      }
      return <Fragment key={i}>{part.text}</Fragment>;
    })}
  </>
);

const FormattedText = ({ text, className }: { text: string; className?: string }) => (
  <div className={`formatted-text${className ? ` ${className}` : ""}`}>
    {parseBlocks(text).map((block, i) => {
      if (block.type === "heading") {
        return (
          <h4 key={i}>
            <InlineText text={block.text} />
          </h4>
        );
      }
      if (block.type === "paragraph") {
        return (
          <p key={i}>
            {block.lines.map((line, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                <InlineText text={line} />
              </Fragment>
            ))}
          </p>
        );
      }
      const List = block.type === "bullets" ? "ul" : "ol";
      return (
        <List key={i}>
          {block.items.map((item, j) => (
            <li key={j}>
              <InlineText text={item} />
            </li>
          ))}
        </List>
      );
    })}
  </div>
);

export default FormattedText;
