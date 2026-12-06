'use client';
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Code2, Eye, X, Copy, Download, Check, FileCode, FileText } from 'lucide-react';
import { Button, IconButton, Chip, cx } from './ui';

export interface ArtifactData {
  id: string;
  type: string; // e.g., "code/html", "code/react", "text/markdown"
  title: string;
  content: string;
}

interface ArtifactCanvasProps {
  artifact: ArtifactData | null;
  onClose: () => void;
}

export function ArtifactCanvas({ artifact, onClose }: ArtifactCanvasProps) {
  const [activeTab, setActiveTab] = useState<'preview' | 'code'>('preview');
  const [copied, setCopied] = useState(false);

  const isHtml = artifact?.type.includes('html');
  const isCode = artifact?.type.startsWith('code/');

  const handleCopy = async () => {
    if (!artifact) return;
    await navigator.clipboard.writeText(artifact.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownload = () => {
    if (!artifact) return;
    const ext = isHtml ? 'html' : artifact.type.includes('react') ? 'tsx' : 'md';
    const blob = new Blob([artifact.content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${artifact.title.replace(/\s+/g, '_')}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!artifact) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ x: '100%', opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: '100%', opacity: 0 }}
        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
        className="fixed inset-y-0 right-0 z-50 w-full max-w-2xl border-l border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              {isHtml ? <FileCode className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-zinc-900 dark:text-white">{artifact.title}</h3>
              <div className="flex items-center gap-2 mt-0.5">
                <Chip tone="neutral" className="data-mono">{artifact.type}</Chip>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <IconButton size="sm" onClick={handleCopy} aria-label="Copy code">
              {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
            </IconButton>
            <IconButton size="sm" onClick={handleDownload} aria-label="Download file">
              <Download className="h-4 w-4" />
            </IconButton>
            <IconButton size="sm" onClick={onClose} aria-label="Close canvas">
              <X className="h-4 w-4" />
            </IconButton>
          </div>
        </div>

        {/* Tabs */}
        {(isHtml || isCode) && (
          <div className="flex border-b border-zinc-200 px-4 dark:border-zinc-800">
            <button
              onClick={() => setActiveTab('preview')}
              className={cx(
                'flex items-center gap-2 px-3 py-2.5 text-xs font-medium border-b-2 transition-colors',
                activeTab === 'preview'
                  ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
                  : 'border-transparent text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300'
              )}
            >
              <Eye className="h-3.5 w-3.5" /> Preview
            </button>
            <button
              onClick={() => setActiveTab('code')}
              className={cx(
                'flex items-center gap-2 px-3 py-2.5 text-xs font-medium border-b-2 transition-colors',
                activeTab === 'code'
                  ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
                  : 'border-transparent text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300'
              )}
            >
              <Code2 className="h-3.5 w-3.5" /> Code
            </button>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-hidden bg-zinc-50 dark:bg-zinc-900/50">
          {activeTab === 'preview' && isHtml ? (
            <iframe
              srcDoc={artifact.content}
              className="h-full w-full border-0 bg-white"
              sandbox="allow-scripts allow-same-origin"
              title={artifact.title}
            />
          ) : (
            <pre className="h-full w-full overflow-auto p-4 font-mono text-xs leading-relaxed text-zinc-800 dark:text-zinc-200">
              <code>{artifact.content}</code>
            </pre>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

// Helper to extract artifacts from LLM response
export function extractArtifacts(content: string): ArtifactData[] {
  const regex = /<artifact\s+type="([^"]+)"\s+title="([^"]+)">[\s\S]*?<\/artifact>/g;
  const artifacts: ArtifactData[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    artifacts.push({
      id: `art-${Date.now()}-${artifacts.length}`,
      type: match[1],
      title: match[2],
      content: match[3].trim(),
    });
  }
  return artifacts;
}

// Helper to strip artifact tags from the visible chat message
export function stripArtifacts(content: string): string {
  return content.replace(/<artifact\s+type="[^"]+"\s+title="[^"]+">[\s\S]*?<\/artifact>/g, '').trim();
}
