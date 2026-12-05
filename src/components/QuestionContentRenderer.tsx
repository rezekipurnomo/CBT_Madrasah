import React from 'react';
import { ZoomIn, ImageOff } from 'lucide-react';
import { MediaLibraryItem } from '../types';
import { sanitizeImageSrc } from '../utils/imageUploadHelper';
import { InlineFormatNode, parseFormattedInlineNodes } from '../utils/questionFormatHelper';

interface QuestionContentRendererProps {
  text: string;
  mediaLibrary: MediaLibraryItem[];
  className?: string;
  onZoomImage?: (url: string, caption?: string) => void;
  imageMaxHeightClass?: string;
}

const TOKEN_SPLIT_REGEX = /(\[GAMBAR:[^\]]+\])/g;
const TOKEN_PARSE_REGEX = /^\[GAMBAR:([^\]|]+)(?:\|([^\]]*))?\]$/;

function renderInlineNodes(nodes: InlineFormatNode[], keyPrefix: string): React.ReactNode {
  return nodes.map((node, i) => {
    const key = `${keyPrefix}-${i}`;
    if (node.type === 'text') {
      return <React.Fragment key={key}>{node.text}</React.Fragment>;
    }
    const children = renderInlineNodes(node.children, key);
    if (node.type === 'bold') {
      return (
        <strong key={key} className="font-bold">
          {children}
        </strong>
      );
    }
    if (node.type === 'italic') {
      return (
        <em key={key} className="italic">
          {children}
        </em>
      );
    }
    return (
      <u key={key} className="underline underline-offset-2 decoration-1">
        {children}
      </u>
    );
  });
}

export const FormattedQuestionText: React.FC<{ text: string; className?: string }> = ({
  text,
  className
}) => {
  const nodes = React.useMemo(() => parseFormattedInlineNodes(text || ''), [text]);
  if (className) {
    return <span className={className}>{renderInlineNodes(nodes, 'fmt')}</span>;
  }
  return <>{renderInlineNodes(nodes, 'fmt')}</>;
};

export const QuestionContentRenderer: React.FC<QuestionContentRendererProps> = ({
  text,
  mediaLibrary,
  className = '',
  onZoomImage,
  imageMaxHeightClass = 'max-h-64'
}) => {
  const mediaMap = React.useMemo(() => {
    const map = new Map<string, MediaLibraryItem>();
    mediaLibrary.forEach(item => map.set(item.id, item));
    return map;
  }, [mediaLibrary]);

  const parts = React.useMemo(() => (text || '').split(TOKEN_SPLIT_REGEX), [text]);

  return (
    <div className={`whitespace-pre-line break-words leading-relaxed ${className}`}>
      {parts.map((part, idx) => {
        if (!part) return null;
        const match = TOKEN_PARSE_REGEX.exec(part);
        if (!match) {
          return <FormattedQuestionText key={idx} text={part} />;
        }

        const mediaId = match[1].trim();
        const caption = (match[2] || '').trim();
        const item = mediaMap.get(mediaId);
        const safeSrc = sanitizeImageSrc(item?.dataUrl);

        if (!safeSrc) {
          return (
            <span
              key={idx}
              className="inline-flex items-center gap-1.5 my-2 px-2.5 py-1.5 rounded-lg bg-[var(--cbt-amber-bg)] border border-[var(--cbt-amber-border)] text-[var(--cbt-amber-text)] text-xs font-medium"
            >
              <ImageOff className="w-3.5 h-3.5 shrink-0" />
              <span>Gambar pustaka tidak ditemukan ({caption || mediaId})</span>
            </span>
          );
        }

        return (
          <span key={idx} className="block my-2.5">
            <span className="relative inline-block max-w-full rounded-xl overflow-hidden border border-[var(--cbt-border-strong)] bg-[var(--cbt-bg-subtle)] group">
              <img
                src={safeSrc}
                alt={caption || item?.name || 'Gambar soal'}
                referrerPolicy="no-referrer"
                onClick={() => onZoomImage?.(safeSrc, caption || item?.name)}
                className={`${imageMaxHeightClass} w-auto max-w-full object-contain ${
                  onZoomImage ? 'cursor-zoom-in' : ''
                }`}
              />
              {onZoomImage && (
                <button
                  type="button"
                  onClick={() => onZoomImage(safeSrc, caption || item?.name)}
                  className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/60 text-white opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                  title="Perbesar Gambar"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              )}
            </span>
            {caption && (
              <span className="block text-[11px] text-[var(--cbt-text-muted)] mt-1 italic">
                {caption}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
};
