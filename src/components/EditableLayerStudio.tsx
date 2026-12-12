import React, { useEffect, useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  Layers,
  Send,
  Sparkles,
} from 'lucide-react';
import type { ArtifactKind, IngestedArtifact } from '../types/gas';

interface EditableLayerStudioProps {
  onIngestSvg: (payload: {
    name: string;
    filename: string;
    source: string;
    kind: ArtifactKind;
  }) => Promise<IngestedArtifact>;
}

interface ParsedLayer {
  id: string;
  label: string;
  visible: boolean;
  fill: string;
  stroke: string;
  texts: Array<{ index: number; content: string }>;
}

const DEFAULT_LAYERED_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450">
  <g id="layer-backdrop" data-layer-name="Canvas Backdrop">
    <rect x="0" y="0" width="800" height="450" fill="#F8FAFC" />
    <rect x="24" y="24" width="752" height="402" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5" />
  </g>
  <g id="layer-mesh-links" data-layer-name="Swarm Topology Links">
    <line x1="180" y1="225" x2="400" y2="140" stroke="#94A3B8" stroke-width="2" />
    <line x1="180" y1="225" x2="400" y2="310" stroke="#94A3B8" stroke-width="2" />
    <line x1="400" y1="140" x2="620" y2="225" stroke="#2563EB" stroke-width="2.5" />
    <line x1="400" y1="310" x2="620" y2="225" stroke="#0D9488" stroke-width="2.5" />
  </g>
  <g id="layer-nodes" data-layer-name="Verified Mesh Nodes">
    <circle cx="180" cy="225" r="44" fill="#EFF6FF" stroke="#2563EB" stroke-width="2" />
    <circle cx="400" cy="140" r="44" fill="#F0FDFA" stroke="#0D9488" stroke-width="2" />
    <circle cx="400" cy="310" r="44" fill="#EFF6FF" stroke="#2563EB" stroke-width="2" />
    <circle cx="620" cy="225" r="48" fill="#0F172A" stroke="#1E293B" stroke-width="2" />
  </g>
  <g id="layer-labels" data-layer-name="Editable Node Labels">
    <text x="180" y="229" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="600" fill="#1E3A8A">Ingest Gate</text>
    <text x="400" y="144" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="600" fill="#115E59">Symbolic Proof</text>
    <text x="400" y="314" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="600" fill="#1E3A8A">Neural Swarm</text>
    <text x="620" y="229" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="600" fill="#FFFFFF">Zero-Trust Host</text>
  </g>
</svg>`;

function parseSvgLayers(svgMarkup: string): { cleanSvg: string; layers: ParsedLayer[] } {
  const sanitized = DOMPurify.sanitize(svgMarkup, { USE_PROFILES: { svg: true } });
  const parser = new DOMParser();
  const doc = parser.parseFromString(sanitized, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) return { cleanSvg: sanitized, layers: [] };

  const groupElements = Array.from(svgEl.children).filter(
    (el): el is SVGGElement => el.tagName.toLowerCase() === 'g',
  );

  const layers: ParsedLayer[] = groupElements.map((g, idx) => {
    const id = g.getAttribute('id') || `layer-${idx + 1}`;
    const label = g.getAttribute('data-layer-name') || id;
    const styleDisplay = g.getAttribute('display');
    const visible = styleDisplay !== 'none';

    const firstShape = g.querySelector('rect, circle, path, polygon, line, ellipse');
    const fillAttr = firstShape?.getAttribute('fill');
    const strokeAttr = firstShape?.getAttribute('stroke');
    const fill = fillAttr && /^#[0-9a-fA-F]{3,8}$/.test(fillAttr) ? fillAttr : '#2563EB';
    const stroke = strokeAttr && /^#[0-9a-fA-F]{3,8}$/.test(strokeAttr) ? strokeAttr : '#0F172A';

    const textEls = Array.from(g.querySelectorAll('text'));
    const texts = textEls.map((t, tIdx) => ({
      index: tIdx,
      content: t.textContent ?? '',
    }));

    return { id, label, visible, fill, stroke, texts };
  });

  return { cleanSvg: sanitized, layers };
}

export const EditableLayerStudio: React.FC<EditableLayerStudioProps> = ({
  onIngestSvg,
}) => {
  const [svgMarkup, setSvgMarkup] = useState<string>(DEFAULT_LAYERED_SVG);
  const [prompt, setPrompt] = useState(
    'Neurosymbolic Generative Address System mesh architecture showing VM host, AST prover, and dual-swarm nodes',
  );
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '4:3' | '1:1'>('16:9');
  const [generating, setGenerating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [layers, setLayers] = useState<ParsedLayer[]>([]);

  const sanitizedSvg = useMemo(
    () => DOMPurify.sanitize(svgMarkup, { USE_PROFILES: { svg: true } }),
    [svgMarkup],
  );

  useEffect(() => {
    const parsed = parseSvgLayers(sanitizedSvg);
    setLayers(parsed.layers);
  }, [sanitizedSvg]);

  const mutateSvgDom = (mutator: (svgEl: SVGSVGElement) => void) => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(sanitizedSvg, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return;
    mutator(svgEl);
    const serialized = new XMLSerializer().serializeToString(svgEl);
    setSvgMarkup(DOMPurify.sanitize(serialized, { USE_PROFILES: { svg: true } }));
  };

  const handleToggleLayer = (layerId: string) => {
    mutateSvgDom((svgEl) => {
      const target = Array.from(svgEl.children).find(
        (el) => el.tagName.toLowerCase() === 'g' && (el.getAttribute('id') || '') === layerId,
      );
      if (!target) return;
      const isHidden = target.getAttribute('display') === 'none';
      if (isHidden) {
        target.removeAttribute('display');
      } else {
        target.setAttribute('display', 'none');
      }
    });
  };

  const handleMoveLayer = (index: number, direction: -1 | 1) => {
    mutateSvgDom((svgEl) => {
      const groups = Array.from(svgEl.children).filter(
        (el) => el.tagName.toLowerCase() === 'g',
      );
      const targetIdx = index + direction;
      if (targetIdx < 0 || targetIdx >= groups.length) return;
      const current = groups[index];
      const sibling = groups[targetIdx];
      if (direction === -1) {
        svgEl.insertBefore(current, sibling);
      } else {
        svgEl.insertBefore(sibling, current);
      }
    });
  };

  const handleUpdateText = (layerId: string, textIdx: number, nextText: string) => {
    mutateSvgDom((svgEl) => {
      const target = Array.from(svgEl.children).find(
        (el) => el.tagName.toLowerCase() === 'g' && (el.getAttribute('id') || '') === layerId,
      );
      if (!target) return;
      const textEls = target.querySelectorAll('text');
      if (textEls[textIdx]) {
        textEls[textIdx].textContent = nextText;
      }
    });
  };

  const handleRestyleLayer = (layerId: string, prop: 'fill' | 'stroke', color: string) => {
    mutateSvgDom((svgEl) => {
      const target = Array.from(svgEl.children).find(
        (el) => el.tagName.toLowerCase() === 'g' && (el.getAttribute('id') || '') === layerId,
      );
      if (!target) return;
      const shapes = target.querySelectorAll('rect, circle, path, polygon, line, ellipse');
      shapes.forEach((shape) => {
        if (prop === 'fill' && shape.getAttribute('fill') !== 'none') {
          shape.setAttribute('fill', color);
        }
        if (prop === 'stroke' && shape.getAttribute('stroke') !== 'none') {
          shape.setAttribute('stroke', color);
        }
      });
    });
  };

  const handleGenerateSvg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setGenerating(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/layers/generate-svg', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          aspectRatio,
          stylePreset: 'Technical architectural vector diagram with clean slate and cobalt accents',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Generation failed.');
      setSvgMarkup(DOMPurify.sanitize(data.svg, { USE_PROFILES: { svg: true } }));
      setStatusMsg(`Generated sanitized layered SVG via ${data.modelUsed}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'SVG generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleExportSvg = () => {
    const blob = new Blob([sanitizedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gas-editable-layers.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSendToPipeline = async () => {
    try {
      const art = await onIngestSvg({
        name: 'Layered Mesh Diagram',
        filename: `mesh-diagram-${Date.now().toString(36)}.svg`,
        source: sanitizedSvg,
        kind: 'asset',
      });
      setStatusMsg(
        `Verified & mounted SVG asset to ${art.route.gasAddress} (Trust ${art.route.trustScore}/100).`,
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Pipeline ingestion failed.');
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleGenerateSvg}
        className="flex flex-wrap items-end gap-4 rounded-lg border border-slate-200 bg-white p-5"
      >
        <label className="min-w-[260px] flex-1">
          <span className="text-xs font-medium text-slate-700">
            Layered Vector Prompt (Generates editable &lt;g&gt; groups &amp; &lt;text&gt; nodes)
          </span>
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
        </label>

        <label className="w-28">
          <span className="text-xs font-medium text-slate-700">Aspect Ratio</span>
          <select
            value={aspectRatio}
            onChange={(e) => setAspectRatio(e.target.value as '16:9' | '4:3' | '1:1')}
            className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
          >
            <option value="16:9">16:9</option>
            <option value="4:3">4:3</option>
            <option value="1:1">1:1</option>
          </select>
        </label>

        <button
          type="submit"
          disabled={generating}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{generating ? 'Synthesizing Layers...' : 'Generate Layers'}</span>
        </button>
      </form>

      {statusMsg && (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-700">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Live Sanitized SVG Viewport */}
        <div className="flex flex-col rounded-lg border border-slate-200 bg-white xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-blue-600" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                01. Sanitized Vector Canvas
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportSvg}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export .svg</span>
              </button>
              <button
                type="button"
                onClick={handleSendToPipeline}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Ingest to Mesh</span>
              </button>
            </div>
          </div>

          <div className="flex flex-1 items-center justify-center bg-slate-50 p-6">
            <div
              className="w-full overflow-hidden rounded-md border border-slate-200 bg-white [&>svg]:h-auto [&>svg]:w-full"
              dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
            />
          </div>
        </div>

        {/* Layer Inspector & Live Text / Color Controls */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 xl:col-span-5">
          <div className="border-b border-slate-200 pb-3">
            <h3 className="font-display text-base font-semibold text-slate-900">
              02. Layer Stack & Live Copy Editor
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Toggle &lt;g&gt; visibility, reorder z-index, restyle fills/strokes, and edit &lt;text&gt; nodes live.
            </p>
          </div>

          <div className="mt-4 divide-y divide-slate-200">
            {layers.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No &lt;g&gt; layers found in the active SVG.
              </p>
            ) : (
              layers.map((layer, idx) => (
                <div key={layer.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-slate-900">
                        {layer.label}
                      </div>
                      <div className="font-mono text-[11px] text-slate-400">#{layer.id}</div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleMoveLayer(idx, -1)}
                        disabled={idx === 0}
                        title="Move Layer Backward"
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveLayer(idx, 1)}
                        disabled={idx === layers.length - 1}
                        title="Move Layer Forward"
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleLayer(layer.id)}
                        title={layer.visible ? 'Hide Layer' : 'Show Layer'}
                        className="rounded border border-slate-200 p-1 text-slate-700 hover:bg-slate-50"
                      >
                        {layer.visible ? (
                          <Eye className="h-3.5 w-3.5" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Color Controls */}
                  <div className="flex items-center gap-4 text-xs text-slate-600">
                    <label className="inline-flex items-center gap-1.5">
                      <span>Fill</span>
                      <input
                        type="color"
                        value={layer.fill}
                        onChange={(e) => handleRestyleLayer(layer.id, 'fill', e.target.value)}
                        className="h-5 w-7 cursor-pointer rounded border border-slate-200 bg-transparent p-0"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <span>Stroke</span>
                      <input
                        type="color"
                        value={layer.stroke}
                        onChange={(e) => handleRestyleLayer(layer.id, 'stroke', e.target.value)}
                        className="h-5 w-7 cursor-pointer rounded border border-slate-200 bg-transparent p-0"
                      />
                    </label>
                  </div>

                  {/* Editable Text Copy Nodes */}
                  {layer.texts.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {layer.texts.map((t) => (
                        <input
                          key={t.index}
                          type="text"
                          value={t.content}
                          onChange={(e) =>
                            handleUpdateText(layer.id, t.index, e.target.value)
                          }
                          className="w-full rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                        />
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
