import type { RubySegment } from '../shared/types';

interface JapaneseTextProps {
  segments?: RubySegment[];
  fallbackText: string;
  showFurigana: boolean;
  romaji?: string;
  showRomaji?: boolean;
  className?: string;
  romajiClassName?: string;
}

export function JapaneseText({
  segments,
  fallbackText,
  showFurigana,
  romaji,
  showRomaji = false,
  className = '',
  romajiClassName = '',
}: JapaneseTextProps) {
  const hasSegments = Array.isArray(segments) && segments.length > 0;

  return (
    <span className="inline-block">
      <span className={`font-jp leading-[1.95] text-[#1F242B] ${className}`}>
        {hasSegments
          ? segments.map((seg, idx) =>
              seg.reading && showFurigana ? (
                <ruby key={`${idx}-${seg.text}`}>
                  {seg.text}
                  <rp>(</rp>
                  <rt>{seg.reading}</rt>
                  <rp>)</rp>
                </ruby>
              ) : (
                <span key={`${idx}-${seg.text}`}>{seg.text}</span>
              )
            )
          : fallbackText}
      </span>
      {showRomaji && romaji ? (
        <span
          className={`mt-0.5 block font-mono text-[12px] tracking-[0.01em] text-[#5B6068] ${romajiClassName}`}
        >
          {romaji}
        </span>
      ) : null}
    </span>
  );
}
