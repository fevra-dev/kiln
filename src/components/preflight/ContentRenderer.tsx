'use client';

import { FC } from 'react';
import { TextLink } from '@/components/ui/TextLink';

interface ContentRendererProps {
  contentType: string;
  contentUrl: string;
  contentLength: number;
  inscriptionId: string;
}

/**
 * Renders inscription content by content-type.
 * - image/*: <img>
 * - text/* and application/json: sandboxed <iframe>
 * - text/html: sandboxed <iframe> with external-link escape hatch
 * - video/audio: native <video>/<audio> controls
 * - other: download link with file metadata
 */
export const ContentRenderer: FC<ContentRendererProps> = ({
  contentType,
  contentUrl,
  contentLength,
  inscriptionId,
}) => {
  const externalUrl = `https://ordinals.com/inscription/${inscriptionId}`;

  if (contentType.startsWith('image/')) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- the image optimizer stays off, see next.config.js
      <img
        src={contentUrl}
        alt={`Inscription ${inscriptionId}`}
        className="block h-64 w-64 border border-line object-contain"
      />
    );
  }

  if (contentType.startsWith('text/html')) {
    return (
      <div>
        <iframe
          src={contentUrl}
          sandbox=""
          style={{ width: '100%', height: 256, border: '1px solid currentColor' }}
          title={`Inscription ${inscriptionId}`}
        />
        <p className="mt-2 text-sm text-quiet">
          This is a web page. Its scripts are off here, so it may look different.{' '}
          <TextLink href={externalUrl}>Open it on ordinals.com</TextLink>
        </p>
      </div>
    );
  }

  if (contentType.startsWith('text/') || contentType === 'application/json') {
    return <TextPreview contentUrl={contentUrl} />;
  }

  if (contentType.startsWith('video/')) {
    return (
      <video controls preload="metadata" style={{ maxWidth: 256, maxHeight: 256 }}>
        <source src={contentUrl} type={contentType} />
      </video>
    );
  }

  if (contentType.startsWith('audio/')) {
    return <audio controls preload="metadata" src={contentUrl} />;
  }

  return (
    <p>
      {contentType}, {contentLength.toLocaleString('en-US')} bytes.{' '}
      <TextLink href={contentUrl}>Open the file</TextLink>
    </p>
  );
};

const TextPreview: FC<{ contentUrl: string }> = ({ contentUrl }) => {
  // Reuse the same sandboxed iframe approach for text/JSON content. The
  // browser renders text/plain inline; we just need to keep any embedded
  // active content sandboxed.
  return (
    <iframe
      src={contentUrl}
      sandbox=""
      style={{
        width: '100%',
        height: 256,
        border: '1px solid currentColor',
        background: 'transparent',
      }}
      title="inscription text preview"
    />
  );
};
