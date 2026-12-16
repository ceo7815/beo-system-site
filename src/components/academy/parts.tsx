"use client";

import { useState } from "react";
import { formatIls } from "@/lib/academy/money";
import type { Block } from "@/lib/academy/types";

export function PriceTag({
  priceIls,
  compareAtIls,
  size = "md",
}: {
  priceIls: number;
  compareAtIls: number | null;
  size?: "md" | "lg";
}) {
  const launch = compareAtIls !== null && compareAtIls > priceIls;
  return (
    <p className={size === "lg" ? "mt-4 flex flex-wrap items-end gap-3" : "mt-3 flex flex-wrap items-end gap-2"}>
      <span className={size === "lg" ? "text-4xl font-semibold" : "text-2xl font-semibold"}>{formatIls(priceIls)}</span>
      {launch ? (
        <>
          <span className="text-muted line-through">{formatIls(compareAtIls)}</span>
          <span className="text-sm text-brand-hot">מחיר השקה</span>
        </>
      ) : null}
    </p>
  );
}

export function Blocks({
  blocks,
  copyLabel = "העתקת ההנחיה",
  copiedLabel = "הועתק",
}: {
  blocks: Block[];
  copyLabel?: string;
  copiedLabel?: string;
}) {
  return (
    <div className="space-y-4 text-base leading-8">
      {blocks.map((block, index) => {
        if (block.type === "h2") {
          return (
            <h2 key={index} className="pt-4 text-2xl font-semibold">
              {block.text}
            </h2>
          );
        }
        if (block.type === "p") return <p key={index}>{block.text}</p>;
        if (block.type === "ul") {
          return (
            <ul key={index} className="list-disc space-y-1 pe-5">
              {block.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          );
        }
        if (block.type === "steps") {
          return (
            <ol key={index} className="space-y-2 pe-5">
              {block.items.map((item, step) => (
                <li key={item} className="flex gap-3">
                  <span className="text-brand-hot">{step + 1}.</span>
                  <span>{item}</span>
                </li>
              ))}
            </ol>
          );
        }
        if (block.type === "example") {
          return (
            <aside key={index} className="academy-card">
              <p className="text-sm text-brand-hot">{block.title}</p>
              <p className="mt-2 whitespace-pre-wrap">{block.body}</p>
            </aside>
          );
        }
        return <PromptBlock key={index} title={block.title} body={block.body} copyLabel={copyLabel} copiedLabel={copiedLabel} />;
      })}
    </div>
  );
}

function PromptBlock({ title, body, copyLabel, copiedLabel }: { title: string; body: string; copyLabel: string; copiedLabel: string }) {
  const [done, setDone] = useState(false);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{title}</p>
        <button
          type="button"
          className="academy-btn secondary min-h-10 px-3 text-sm"
          onClick={async () => {
            await navigator.clipboard.writeText(body);
            setDone(true);
            window.setTimeout(() => setDone(false), 1400);
          }}
        >
          {done ? copiedLabel : copyLabel}
        </button>
      </div>
      <pre className="academy-prompt" dir="rtl">
        {body}
      </pre>
    </div>
  );
}

export function Skeleton({ className = "h-8 w-full" }: { className?: string }) {
  return <div className={`academy-skel ${className}`} />;
}
