import { expect, test } from "bun:test";
import { bunEnv, bunExe, tempDir } from "harness";

test("worker_threads inspector Profiler.stop returns profile in worker", async () => {
  // Worker + profiler under ASAN is slow
  Bun.unsafe.gcAggressionLevel(0);
  using dir = tempDir("issue-28472", {
    "index.cjs": `
const { Worker, isMainThread, parentPort } = require('worker_threads');
const inspector = require('inspector');

if (isMainThread) {
  const session = new inspector.Session();
  session.connect();
  session.post('Profiler.enable', () => {
    session.post('Profiler.start', () => {
      const worker = new Worker(__filename);
      worker.on('message', (msg) => {
        console.log('WORKER_RESULT:' + msg);
        session.post('Profiler.stop', (err, result) => {
          if (err) { console.log('MAIN_RESULT:error:' + err.message); return; }
          if (!result || !result.profile) { console.log('MAIN_RESULT:null_profile'); return; }
          if (!result.profile.nodes || !result.profile.nodes.length) { console.log('MAIN_RESULT:empty_nodes'); return; }
          console.log('MAIN_RESULT:ok');
          session.disconnect();
        });
      });
      worker.on('error', (e) => { console.log('WORKER_RESULT:thread_error:' + e.message); });
    });
  });
} else {
  const session = new inspector.Session();
  session.connect();
  session.post('Profiler.enable', () => {
    session.post('Profiler.start', () => {
      let x = 0;
      for (let i = 0; i < 1e5; i++) x += i;
      session.post('Profiler.stop', (err, result) => {
        let msg;
        if (err) msg = 'error:' + err.message;
        else if (!result || !result.profile) msg = 'null_profile';
        else if (!result.profile.nodes || !result.profile.nodes.length) msg = 'empty_nodes';
        else msg = 'ok';
        session.disconnect();
        parentPort.postMessage(msg);
      });
    });
  });
}
`,
  });

  await using proc = Bun.spawn({
    cmd: [bunExe(), "index.cjs"],
    cwd: String(dir),
    env: bunEnv,
    stderr: "pipe",
  });

  const [stdout, stderr, exitCode] = await Promise.all([proc.stdout.text(), proc.stderr.text(), proc.exited]);

  expect(stdout).toContain("WORKER_RESULT:ok");
  expect(stdout).toContain("MAIN_RESULT:ok");
  expect(exitCode).toBe(0);
});
