import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  createSeededArtifacts,
  generateVmProvisionBundle,
  getDefaultVmConfig,
  getInitialMeshNodes,
  verifyArtifactSource,
  verifyCapabilityToken,
} from './src/server/gasEngine.ts';
import {
  analyzeArtifactPurpose,
  generateEditableLayeredSvg,
  repairArtifactCode,
  synthesizeStateSpaceApp,
} from './src/server/geminiService.ts';
import { evaluateSwarmComposition } from './src/server/neurosymbolicEngine.ts';
import type { IngestedArtifact, MeshNode, VmHardeningConfig } from './src/types/gas.ts';

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '4mb' }));

  // In-memory state anchored on real seeded artifacts & server verification
  let artifacts: IngestedArtifact[] = await createSeededArtifacts();
  let vmConfig: VmHardeningConfig = getDefaultVmConfig();
  const baseNodes: MeshNode[] = getInitialMeshNodes();

  function computeNodesWithMounts(): MeshNode[] {
    return baseNodes.map((node) => ({
      ...node,
      mountedArtifactIds: artifacts
        .filter((a) => a.status !== 'failed' && a.route.targetNodeId === node.id)
        .map((a) => a.id),
    }));
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/state', (_req, res) => {
    res.json({
      artifacts,
      nodes: computeNodesWithMounts(),
      vmConfig,
      provisionFiles: generateVmProvisionBundle(vmConfig),
    });
  });

  app.post('/api/vm/provision-bundle', (req, res) => {
    const incoming = req.body as Partial<VmHardeningConfig>;
    vmConfig = { ...vmConfig, ...incoming };
    res.json({
      vmConfig,
      provisionFiles: generateVmProvisionBundle(vmConfig),
    });
  });

  app.post('/api/pipeline/verify', async (req, res) => {
    try {
      const { id, filename, source, language, kind } = req.body ?? {};
      if (!filename || typeof source !== 'string') {
        return res.status(400).json({ error: 'filename and source are required.' });
      }
      const verified = await verifyArtifactSource({
        id: id || `art-${Date.now()}`,
        filename,
        source,
        language,
        kind,
      });

      if (id) {
        artifacts = artifacts.map((a) =>
          a.id === id
            ? {
                ...a,
                source,
                language: verified.language,
                status: verified.status,
                stages: verified.stages,
                proof: verified.proof,
                route: verified.route,
                dependencies: verified.dependencies,
                exports: verified.exports,
                updatedAt: new Date().toISOString(),
              }
            : a,
        );
      }

      res.json({ verified, nodes: computeNodesWithMounts() });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Verification failed.',
      });
    }
  });

  app.post('/api/pipeline/ingest', async (req, res) => {
    try {
      const { name, filename, source, kind, useAiAnalysis } = req.body ?? {};
      if (!filename || typeof source !== 'string') {
        return res.status(400).json({ error: 'filename and source are required.' });
      }

      const id = `art-${Date.now().toString(36)}`;
      const verified = await verifyArtifactSource({
        id,
        filename,
        source,
        kind,
      });

      let purpose = `Ingested ${verified.language.toUpperCase()} artifact (${filename}).`;
      let finalKind = kind || 'component';

      if (useAiAnalysis !== false && process.env.GEMINI_API_KEY) {
        try {
          const aiAnalysis = await analyzeArtifactPurpose(filename, source, verified.language);
          purpose = aiAnalysis.purpose;
          if (!kind) finalKind = aiAnalysis.suggestedKind;
        } catch {
          // Keep deterministic purpose if AI key quota or network fails
        }
      }

      const now = new Date().toISOString();
      const newArtifact: IngestedArtifact = {
        id,
        name: name || filename.replace(/\.[^.]+$/, ''),
        filename,
        language: verified.language,
        kind: finalKind,
        source,
        purpose,
        dependencies: verified.dependencies,
        exports: verified.exports,
        status: verified.status,
        stages: verified.stages,
        proof: verified.proof,
        route: verified.route,
        createdAt: now,
        updatedAt: now,
      };

      artifacts = [newArtifact, ...artifacts];
      res.json({ artifact: newArtifact, nodes: computeNodesWithMounts() });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Ingestion failed.',
      });
    }
  });

  app.post('/api/pipeline/repair', async (req, res) => {
    try {
      const { id, filename, source, language } = req.body ?? {};
      if (!filename || typeof source !== 'string') {
        return res.status(400).json({ error: 'filename and source are required.' });
      }

      const preCheck = await verifyArtifactSource({
        id: id || `repair-${Date.now()}`,
        filename,
        source,
        language,
      });
      const allDiags = preCheck.stages.flatMap((s) => s.diagnostics);
      const { repairedCode, changelog } = await repairArtifactCode(
        filename,
        source,
        preCheck.language,
        allDiags,
      );

      const postCheck = await verifyArtifactSource({
        id: id || `repair-${Date.now()}`,
        filename,
        source: repairedCode,
        language: preCheck.language,
      });

      if (id) {
        artifacts = artifacts.map((a) =>
          a.id === id
            ? {
                ...a,
                source: repairedCode,
                status: postCheck.status,
                stages: postCheck.stages,
                proof: postCheck.proof,
                route: postCheck.route,
                dependencies: postCheck.dependencies,
                exports: postCheck.exports,
                updatedAt: new Date().toISOString(),
              }
            : a,
        );
      }

      res.json({
        repairedCode,
        changelog,
        verified: postCheck,
        nodes: computeNodesWithMounts(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'AI auto-repair failed.',
      });
    }
  });

  app.post('/api/swarm/synthesize', async (req, res) => {
    try {
      const { prompt, mode, seed } = req.body ?? {};
      if (!prompt || typeof prompt !== 'string') {
        return res.status(400).json({ error: 'Prompt is required for state-space synthesis.' });
      }
      const synthMode = mode === 'game' || mode === 'cultivation' ? mode : 'app';
      const numericSeed = Number.isFinite(Number(seed)) ? Number(seed) : 4207;

      const synthesized = await synthesizeStateSpaceApp({
        prompt,
        mode: synthMode,
        seed: numericSeed,
      });

      const id = `synth-${Date.now().toString(36)}`;
      const verified = await verifyArtifactSource({
        id,
        filename: synthesized.filename,
        source: synthesized.htmlSource,
        language: 'html',
        kind: synthMode,
      });

      const now = new Date().toISOString();
      const artifact: IngestedArtifact = {
        id,
        name: synthesized.name,
        filename: synthesized.filename,
        language: 'html',
        kind: synthMode,
        source: synthesized.htmlSource,
        purpose: synthesized.purpose,
        dependencies: verified.dependencies,
        exports: verified.exports,
        status: verified.status,
        stages: verified.stages,
        proof: verified.proof,
        route: verified.route,
        createdAt: now,
        updatedAt: now,
      };

      artifacts = [artifact, ...artifacts];
      res.json({ artifact, nodes: computeNodesWithMounts() });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'State-space synthesis failed.',
      });
    }
  });

  app.post('/api/swarm/compose', (req, res) => {
    const { sourceId, targetId } = req.body ?? {};
    const source = artifacts.find((a) => a.id === sourceId);
    const target = artifacts.find((a) => a.id === targetId);
    if (!source || !target) {
      return res.status(404).json({ error: 'Selected artifacts not found.' });
    }
    const proof = evaluateSwarmComposition(source, target);
    res.json({ composition: proof });
  });

  app.post('/api/layers/generate-svg', async (req, res) => {
    try {
      const { prompt, aspectRatio, stylePreset } = req.body ?? {};
      if (!prompt || typeof prompt !== 'string') {
        return res.status(400).json({ error: 'Prompt is required.' });
      }
      const ratio = aspectRatio === '1:1' || aspectRatio === '4:3' ? aspectRatio : '16:9';
      const result = await generateEditableLayeredSvg({
        prompt,
        aspectRatio: ratio,
        stylePreset: stylePreset || 'Technical precision diagram with muted slate and cobalt palette',
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'SVG layer generation failed.',
      });
    }
  });

  // Real Zero-Trust Sandboxed Preview Gate
  app.get('/api/sandbox/preview/:id', (req, res) => {
    const artifact = artifacts.find((a) => a.id === req.params.id);
    if (!artifact) {
      return res.status(404).send('Artifact not found in GAS mesh registry.');
    }
    const token = typeof req.query.token === 'string' ? req.query.token : undefined;
    if (
      vmConfig.requireCapabilityToken &&
      !verifyCapabilityToken(artifact.id, artifact.route.contentHash, token)
    ) {
      return res
        .status(403)
        .send('403 Forbidden: Invalid or missing zero-trust capability gate token.');
    }
    if (artifact.status === 'failed') {
      return res
        .status(423)
        .send('423 Locked: Artifact failed pre-flight verification and is quarantined.');
    }

    res.setHeader('Content-Security-Policy', vmConfig.cspPolicy);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    if (artifact.language === 'html') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(artifact.source);
    }

    if (artifact.language === 'svg') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(`<!doctype html><html><body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#f8fafc;">${artifact.source}</body></html>`);
    }

    const escaped = artifact.source
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(
      `<!doctype html><html><body style="margin:0;padding:24px;background:#0f172a;color:#e2e8f0;font-family:monospace;font-size:13px;"><div style="margin-bottom:12px;color:#38bdf8;">GAS Zero-Trust Module Sandbox · ${artifact.route.gasAddress}</div><pre style="white-space:pre-wrap;line-height:1.5;">${escaped}</pre></body></html>`,
    );
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GAS Mesh Host running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start GAS Mesh Host:', err);
  process.exit(1);
});
