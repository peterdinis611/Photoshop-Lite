/**
 * Run user plugin scripts inside a sandboxed iframe (no same-origin).
 * Scripts only talk to the host via postMessage + a whitelist of API methods.
 * Network (fetch/XHR) and storage are blocked by the iframe CSP.
 */

export type PluginPublicState = {
  canvasWidth: number;
  canvasHeight: number;
  backgroundColor: string;
  selectedLayerId: string | null;
  selectedLayerIds: string[];
  activeTool: string;
  projectTitle: string;
  zoom: number;
  layers: Array<{
    id: string;
    type: string;
    name: string;
    visible: boolean;
    locked: boolean;
    opacity: number;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
  }>;
};

export type PluginHostHandlers = {
  getPublicState: () => PluginPublicState;
  notifySuccess: (title: string, detail?: string) => void;
  notifyError: (title: string, detail?: string) => void;
  selectLayer: (id: string) => void;
  updateLayer: (id: string, patch: Record<string, unknown>) => void;
  commitHistory: (label: string) => void;
  duplicateLayer: (id: string) => void;
  addAdjustmentLayer: (kind: string) => void;
  setActiveTool: (tool: string) => void;
  exportOpen: () => void;
};

type BridgeRequest = {
  channel: 'pslite-plugin';
  id: string;
  method: string;
  args: unknown[];
};

type BridgeResponse = {
  channel: 'pslite-plugin';
  id: string;
  ok: boolean;
  result?: unknown;
  error?: string;
};

const ALLOWED = new Set([
  'getPublicState',
  'notifySuccess',
  'notifyError',
  'selectLayer',
  'updateLayer',
  'commitHistory',
  'duplicateLayer',
  'addAdjustmentLayer',
  'setActiveTool',
  'exportOpen',
]);

const RUN_TIMEOUT_MS = 15_000;

function buildSrcDoc(source: string): string {
  // Keep user source as a JSON string so it cannot break out of the script tag.
  const encoded = JSON.stringify(source);
  return `<!DOCTYPE html><html><head>
<meta charset="utf-8"/>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; connect-src 'none'; img-src 'none'; style-src 'none'; base-uri 'none'; form-action 'none"/>
</head><body><script>
(function () {
  "use strict";
  var pending = Object.create(null);
  function call(method, args) {
    return new Promise(function (resolve, reject) {
      var id = Math.random().toString(36).slice(2) + Date.now().toString(36);
      pending[id] = { resolve: resolve, reject: reject };
      parent.postMessage({ channel: "pslite-plugin", id: id, method: method, args: args || [] }, "*");
    });
  }
  window.addEventListener("message", function (ev) {
    var data = ev.data;
    if (!data || data.channel !== "pslite-plugin" || !data.id || !pending[data.id]) return;
    var p = pending[data.id];
    delete pending[data.id];
    if (data.ok) p.resolve(data.result);
    else p.reject(new Error(data.error || "Host rejected call"));
  });
  var api = {
    getState: function () { return call("getPublicState", []); },
    notify: {
      success: function (title, detail) { return call("notifySuccess", [title, detail]); },
      error: function (title, detail) { return call("notifyError", [title, detail]); }
    },
    selectLayer: function (id) { return call("selectLayer", [id]); },
    updateLayer: function (id, patch) { return call("updateLayer", [id, patch || {}]); },
    commitHistory: function (label) { return call("commitHistory", [label]); },
    duplicateLayer: function (id) { return call("duplicateLayer", [id]); },
    addAdjustmentLayer: function (kind) { return call("addAdjustmentLayer", [kind]); },
    setActiveTool: function (tool) { return call("setActiveTool", [tool]); },
    exportOpen: function () { return call("exportOpen", []); }
  };
  var userSource = ${encoded};
  Promise.resolve()
    .then(function () {
      var AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
      var fn = new AsyncFunction("api", '"use strict";\\n' + userSource);
      return fn(api);
    })
    .then(function () {
      parent.postMessage({ channel: "pslite-plugin", id: "__done__", ok: true }, "*");
    })
    .catch(function (err) {
      parent.postMessage({
        channel: "pslite-plugin",
        id: "__done__",
        ok: false,
        error: err && err.message ? err.message : String(err)
      }, "*");
    });
})();
</script></body></html>`;
}

export function runPluginInSandbox(
  source: string,
  handlers: PluginHostHandlers
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error('Plugin sandbox requires a browser'));
      return;
    }

    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.cssText =
      'position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none;left:-9999px;top:-9999px';

    let settled = false;
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('Plugin timed out'));
    }, RUN_TIMEOUT_MS);

    const cleanup = () => {
      window.clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      iframe.remove();
    };

    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (err) reject(err);
      else resolve();
    };

    const onMessage = (ev: MessageEvent) => {
      if (ev.source !== iframe.contentWindow) return;
      const data = ev.data as BridgeRequest | BridgeResponse | undefined;
      if (!data || data.channel !== 'pslite-plugin') return;

      if (data.id === '__done__') {
        const done = data as BridgeResponse;
        if (done.ok) finish();
        else finish(new Error(done.error || 'Plugin failed'));
        return;
      }

      const req = data as BridgeRequest;
      if (!req.id || typeof req.method !== 'string') return;
      if (!ALLOWED.has(req.method)) {
        iframe.contentWindow?.postMessage(
          {
            channel: 'pslite-plugin',
            id: req.id,
            ok: false,
            error: `Method not allowed: ${req.method}`,
          } satisfies BridgeResponse,
          '*'
        );
        return;
      }

      void (async () => {
        try {
          const fn = handlers[req.method as keyof PluginHostHandlers] as (
            ...a: unknown[]
          ) => unknown;
          const result = await Promise.resolve(fn(...(req.args || [])));
          iframe.contentWindow?.postMessage(
            {
              channel: 'pslite-plugin',
              id: req.id,
              ok: true,
              result,
            } satisfies BridgeResponse,
            '*'
          );
        } catch (err) {
          iframe.contentWindow?.postMessage(
            {
              channel: 'pslite-plugin',
              id: req.id,
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            } satisfies BridgeResponse,
            '*'
          );
        }
      })();
    };

    window.addEventListener('message', onMessage);
    document.body.appendChild(iframe);
    iframe.srcdoc = buildSrcDoc(source);
  });
}
