import { GoogleGenAI, Type } from '@google/genai';
import type { ArtifactKind, ArtifactLanguage, DiagnosticItem } from '../types/gas.ts';

function getAiClient() {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function analyzeArtifactPurpose(
  filename: string,
  source: string,
  language: ArtifactLanguage,
): Promise<{ purpose: string; suggestedKind: ArtifactKind; behaviorClass: string }> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Analyze this ingested ${language} artifact (${filename}) for the Generative Address System.\n\nCode:\n${source.slice(0, 6000)}`,
    config: {
      systemInstruction:
        'You are an autonomous software ontology analyzer. Summarize the functional purpose in 1 crisp sentence, classify its artifact kind, and output a concise kebab-case behaviorClass.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          purpose: { type: Type.STRING, description: 'One-sentence functional purpose.' },
          suggestedKind: {
            type: Type.STRING,
            description: 'One of: component, app, game, cultivation, asset, document',
          },
          behaviorClass: {
            type: Type.STRING,
            description: 'Kebab-case ontological behavior class, e.g. ui-mesh-panel or seeded-puzzle-engine.',
          },
        },
        required: ['purpose', 'suggestedKind', 'behaviorClass'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim());
  const validKinds: ArtifactKind[] = ['component', 'app', 'game', 'cultivation', 'asset', 'document'];
  const suggestedKind: ArtifactKind = validKinds.includes(parsed.suggestedKind)
    ? parsed.suggestedKind
    : 'component';

  return {
    purpose: parsed.purpose || `Ingested ${language.toUpperCase()} module (${filename}).`,
    suggestedKind,
    behaviorClass: (parsed.behaviorClass || 'logic-module')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .slice(0, 36),
  };
}

export async function repairArtifactCode(
  filename: string,
  source: string,
  language: ArtifactLanguage,
  diagnostics: DiagnosticItem[],
): Promise<{ repairedCode: string; changelog: string }> {
  const ai = getAiClient();
  const diagSummary = diagnostics
    .map((d) => `[${d.severity.toUpperCase()}${d.line ? ` line ${d.line}` : ''}] (${d.rule || 'CHECK'}): ${d.message}`)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Fix ALL syntax errors, compilation issues, and zero-trust security violations in ${filename} (${language}).\n\nDiagnostics:\n${diagSummary}\n\nSource:\n${source}`,
    config: {
      systemInstruction:
        'You are a strict compiler and security repair engineer. Fix every syntax error, remove unsafe eval/new Function/document.cookie/window.top/external CDN calls, preserve functionality, and return clean valid code.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          repairedCode: { type: Type.STRING, description: 'Complete fixed source code.' },
          changelog: { type: Type.STRING, description: 'Concise 1-2 sentence explanation of fixes applied.' },
        },
        required: ['repairedCode', 'changelog'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim());
  if (!parsed.repairedCode) {
    throw new Error('AI repair did not return valid source code.');
  }
  return {
    repairedCode: parsed.repairedCode,
    changelog: parsed.changelog || 'Applied syntax and security boundary repairs.',
  };
}

export async function synthesizeStateSpaceApp(params: {
  prompt: string;
  mode: 'app' | 'game' | 'cultivation';
  seed: number;
}): Promise<{ name: string; filename: string; purpose: string; htmlSource: string }> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Synthesize a self-contained interactive ${params.mode} driven by deterministic seeded state-space logic (seed=${params.seed}).\nUser Goal: ${params.prompt}`,
    config: {
      systemInstruction: `You are the Generative State-Space & Dual-Swarm Synthesizer.
Output a complete, self-contained single-file HTML5 document (<!doctype html>...</html>) with inline <style> and inline <script>.
STRICT ZERO-TRUST SANDBOX RULES:
- NO external scripts, NO external stylesheets, NO Google Fonts CDN, NO fetch() calls.
- NO eval(), NO new Function(), NO document.cookie, NO window.top, NO innerHTML with untrusted strings (use textContent / createElement).
- Include a Mulberry32 deterministic PRNG seeded with ${params.seed}.
- Clean, readable modern UI centered in the viewport with responsive controls.`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          filename: { type: Type.STRING },
          purpose: { type: Type.STRING },
          htmlSource: { type: Type.STRING },
        },
        required: ['name', 'filename', 'purpose', 'htmlSource'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim());
  if (!parsed.htmlSource) {
    throw new Error('State-space synthesizer returned empty HTML.');
  }
  const safeSlug = (parsed.filename || `synth-${params.mode}.html`)
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, '-');
  return {
    name: parsed.name || 'Synthesized State-Space Module',
    filename: safeSlug.endsWith('.html') ? safeSlug : `${safeSlug}.html`,
    purpose: parsed.purpose || `Deterministic ${params.mode} synthesized from seed ${params.seed}.`,
    htmlSource: parsed.htmlSource,
  };
}

export async function generateEditableLayeredSvg(params: {
  prompt: string;
  aspectRatio: '16:9' | '4:3' | '1:1';
  stylePreset: string;
}): Promise<{ svg: string; modelUsed: string }> {
  const ai = getAiClient();
  const viewBoxMap = {
    '16:9': '0 0 800 450',
    '4:3': '0 0 800 600',
    '1:1': '0 0 600 600',
  };
  const viewBox = viewBoxMap[params.aspectRatio];

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Create a clean, structured, multi-layer editable SVG graphic.\nPrompt: ${params.prompt}\nVisual Style: ${params.stylePreset}\nViewBox: ${viewBox}`,
    config: {
      systemInstruction: `Return ONLY valid JSON containing a pure <svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"> document.
CRITICAL LAYER STRUCTURE:
- Group artwork into 4 to 6 distinct top-level <g id="layer-..." data-layer-name="..."> elements (e.g., layer-background, layer-grid, layer-nodes, layer-annotations, layer-labels).
- Include at least 3 editable <text> elements inside a dedicated labels layer so the user can edit copy live.
- Use clean vector paths, rects, circles, lines, and solid hex fill/stroke colors (no external image URLs, no <script>, no event handlers).`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          svg: { type: Type.STRING, description: 'Complete valid SVG markup with named <g> layers and <text> nodes.' },
        },
        required: ['svg'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim());
  if (!parsed.svg || !parsed.svg.includes('<svg')) {
    throw new Error('SVG synthesizer did not return valid SVG markup.');
  }
  return {
    svg: parsed.svg,
    modelUsed: 'gemini-4-hydrogen',
  };
}
