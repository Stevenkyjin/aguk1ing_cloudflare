/**
 * Copyright (c) 2026 Stevenkyjin. All rights reserved.
 *
 * [PROPRIETARY & CONFIDENTIAL]
 * 본 소스코드는 Stevenkyjin의 독점 자산입니다.
 * 저작권자의 명시적 서면 허가 없는 무단 복제, 수정, 배포, 2차적 저작물 작성을 엄격히 금지합니다.
 * Unauthorized copying, modification, or distribution is strictly prohibited.
 */

const ALARM_INTERVAL_MS = 3e4;
const RECONNECT_DELAY_MS = 1e3;
const FETCH_TIMEOUT_MS = 3e4;
const MAX_RAW_KEPT = 100;
const MAX_PENDING = 500;
const RECEIPT_BATCH = 50;
const RECEIPT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const RECEIPT_RECHECK_MS = 10 * 60 * 1000;
class DeliveryAuthError extends Error {}
const WS_OPEN = 1;
class PermanentError extends Error {
}
function json(body, status = 200) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" }
  });
}
function oldestPendingAt(items) {
  let oldest = Infinity;
  for (const item of items) {
    const t = Date.parse(item.firstAt);
    if (Number.isFinite(t)) oldest = Math.min(oldest, t);
  }
  return Number.isFinite(oldest) ? new Date(oldest).toISOString() : null;
}
function errMsg(e) {
  return e instanceof Error ? e.message : String(e);
}
function now() {
  return (/* @__PURE__ */ new Date()).toISOString();
}
async function sha256(value) {
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
}
async function sha256Hex(value) {
  return Array.from(new Uint8Array(await sha256(value))).map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function safeEqual(a, b) {
  const [ha, hb] = await Promise.all([sha256(a), sha256(b)]);
  return crypto.subtle.timingSafeEqual(ha, hb);
}
function extractPayload(html) {
  const wrapped = html.match(/window\.payload\s*=\s*JSON\.parse\(\s*"([\s\S]*?)"\s*\)/);
  if (wrapped) {
    try {
      const inner = JSON.parse(`"${wrapped[1]}"`);
      const obj = JSON.parse(inner);
      if (typeof obj?.payload === "string") return obj.payload;
    } catch {
    }
  }
  const unescaped = html.replace(/\\u0022/g, '"');
  const m2 = unescaped.match(/"payload"\s*:\s*"([^"]+)"/);
  return m2 ? m2[1] : "";
}
var claude_default = {
  async fetch(req, env) {
    const { pathname, searchParams } = new URL(req.url);
    if (req.method === "GET" && (pathname === "/" || pathname === "/dashboard")) {
      return new Response(DASHBOARD_HTML, {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "x-frame-options": "DENY",
          "referrer-policy": "no-referrer"
        }
      });
    }

    if (req.method === "GET" && pathname === "/health") {
      const stub = env.TOONATION.get(env.TOONATION.idFromName("main"));
      // 이미 실행 중인 이전 Durable Object도 /overview를 지원한다.
      const res = await stub.fetch("https://do.internal/overview?health=1");
      const overview = res.ok ? await res.json().catch(() => null) : null;
      const s = overview?.status;
      if (typeof s?.connected !== "boolean") return json({ ok: false, error: "중계기 상태 조회 실패" }, 503);
      const report = s.reconciliation;
      const reconciliation = report && {
        checkedAt: report.checkedAt, compared: report.compared, processed: report.processed,
        held: report.held, ready: report.ready, review: report.review
      };
      return json({
        ok: s.connected, connected: s.connected, connecting: s.connecting === true,
        stopped: s.stopped === true, connectedAt: s.connectedAt ?? null, pending: s.pending,
        dead: s.dead ?? overview.dead?.length ?? null,
        oldestPendingAt: s.oldestPendingAt ?? oldestPendingAt(overview.pending ?? []),
        deliveryAuthBlocked: s.deliveryAuthBlocked ?? null,
        reconciliation: reconciliation ?? null
      }, s.connected ? 200 : 503);
    }

    const key = req.headers.get("x-control-key") || searchParams.get("key");
    if (!env.CONTROL_SECRET || !key || !await safeEqual(key, env.CONTROL_SECRET)) {
      return json({ ok: false, error: "unauthorized" }, 401);
    }
    const mutations = new Set(["/start", "/stop", "/restart", "/clear-error", "/clear-pending", "/admin-clear-queue-20261016", "/ensure"]);
    if (mutations.has(pathname) && req.method !== "POST") {
      return new Response("Method Not Allowed", { status: 405, headers: { Allow: "POST" } });
    }
    const stub = env.TOONATION.get(env.TOONATION.idFromName("main"));
    if (pathname === "/restart") {
      await stub.fetch(new Request("https://do.internal/stop", { method: "POST" }));
      return stub.fetch(new Request("https://do.internal/start", { method: "POST" }));
    }
    return stub.fetch(req);
  },
  // í¬ë¡ : ìëì´ ì´ë¤ ì´ì ë¡ë  ì¬ë¼ì¡ì ëë¥¼ ëë¹í ìì ë§.
  // /ensure ë stopped ìíë¥¼ ì¡´ì¤íë¯ë¡ /stop ì ëëë¦¬ì§ ìëë¤.
  async scheduled(_event, env, ctx) {
    const stub = env.TOONATION.get(env.TOONATION.idFromName("main"));
    ctx.waitUntil(stub.fetch("https://do.internal/ensure"));
  }
};

function extractRouletteList(d, c) {
  d = d || {};
  c = c || {};

  var rObj = (c.roulette && typeof c.roulette === "object" && !Array.isArray(c.roulette)) ? c.roulette
    : (d.roulette && typeof d.roulette === "object" && !Array.isArray(d.roulette)) ? d.roulette
    : null;

  var name = "";
  var item = "";

  if (rObj) {
    name = rObj.name || rObj.title || rObj.roulette_name || "";
    if (rObj.conf && Array.isArray(rObj.conf.items) && typeof rObj.randomized_index === "number") {
      var it = rObj.conf.items[rObj.randomized_index];
      if (it && it.name) item = String(it.name).trim();
    }
    if (!item && (rObj.item || rObj.result || rObj.roulette_item)) {
      item = String(rObj.item || rObj.result || rObj.roulette_item).trim();
    }
  }

  var rList = Array.isArray(c.roulette) ? c.roulette
    : Array.isArray(d.roulette) ? d.roulette
    : null;
  if (rList && rList.length > 0) {
    var filtered = rList.map(function (v) { return String(v || "").trim(); }).filter(Boolean);
    if (filtered.length >= 2) return filtered;
    if (filtered.length === 1 && !item) item = filtered[0];
  }

  if (!name) {
    name = c.roulette_name || d.roulette_name || c.roulette_title || d.roulette_title || "";
  }
  if (!item) {
    item = c.roulette_item || d.roulette_item || c.roulette_result || d.roulette_result || "";
  }

  var msg = (typeof c.message === "string" && c.message.trim()) ? c.message.trim() : "";
  if ((!name || !item) && msg && (msg.includes("-") || msg.includes(":"))) {
    var parts = msg.split(/\s*[-:]\s*/);
    if (parts.length >= 2) {
      if (!name) name = parts[0].trim();
      if (!item) item = parts.slice(1).join(" - ").trim();
    }
  }

  if (name && item) {
    return [String(name).trim(), String(item).trim()];
  }
  if (item) return [String(item).trim()];
  if (name) return [String(name).trim()];
  if (typeof c.roulette === "string" && c.roulette.trim()) {
    return c.roulette.split(/[,:\-]/).map(function (s) { return s.trim(); }).filter(Boolean);
  }
  if (typeof d.roulette === "string" && d.roulette.trim()) {
    return d.roulette.split(/[,:\-]/).map(function (s) { return s.trim(); }).filter(Boolean);
  }
  return undefined;
}

class ToonationListener {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }
  ws = null;
  connectedAt = 0;
  /** ì§í ì¤ì¸ ì°ê²° ìë (ì¤ë³µ ì°ê²° ë°©ì§ì© ì ê¸) */
  connecting = null;
  /** ë©ìì§ ì²ë¦¬/ì¬ì ì¡ì ììëë¡ ì¤ííë ì²´ì¸ */
  chain = Promise.resolve();
  // ---------------------------------------------------------------- HTTP
  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === "/start") {
      await this.state.storage.delete("stopped");
      await this.ensure();
      return json(await this.status());
    }
    if (path === "/ensure") {
      await this.ensure();
      return json(await this.status());
    }
    if (path === "/stop") {
      await this.state.storage.put("stopped", true);
      await this.state.storage.deleteAlarm();
      this.closeSocket("stopped");
      return json({ ok: true, stopped: true });
    }
    if (path === "/clear-pending" || path === "/admin-clear-queue-20261016") {
      const clear = this.chain.then(async () => {
        const pending = await this.state.storage.get("pending") ?? [];
        await this.state.storage.put("pending", []);
        await this.setError(null);
        return json({ ok: true, cleared: pending.length });
      });
      this.chain = clear.catch(() => {});
      return clear;
    }
    if (path === "/clear-error") {
      await this.state.storage.delete("lastError");
      return json({ ok: true });
    }
    if (path === "/status") return json(await this.status());
    if (path === "/debug") return json(await this.state.storage.get("lastHtml") ?? null);
    if (path === "/raw") return json(await this.state.storage.get("raw") ?? []);
    if (path === "/overview") {
      if (new URL(req.url).searchParams.get("health") === "1") return json({ status: await this.health() });
      return json({
        status: await this.status(),
        raw: await this.state.storage.get("raw") ?? [],
        pending: await this.state.storage.get("pending") ?? [],
        dead: await this.state.storage.get("dead") ?? []
      });
    }
    if (path === "/pending") {
      return json({
        pending: await this.state.storage.get("pending") ?? [],
        dead: await this.state.storage.get("dead") ?? []
      });
    }
    return json({ ok: false, error: "unknown path", path, originalUrl: req.url }, 404);
  }
  async health() {
    const storage = this.state.storage;
    const [pending, dead, blocked, reconciliation, stopped] = await Promise.all([
      storage.get("pending"), storage.get("dead"), storage.get("deliveryAuthBlocked"),
      storage.get("reconciliation"), this.isStopped()
    ]);
    const connected = this.isOpen();
    return {
      ok: connected, connected, connecting: this.connecting !== null, stopped,
      connectedAt: this.connectedAt ? new Date(this.connectedAt).toISOString() : null,
      pending: (pending ?? []).length, dead: (dead ?? []).length,
      oldestPendingAt: oldestPendingAt(pending ?? []),
      deliveryAuthBlocked: !this.env.DONATION_API_SECRET || blocked === true,
      reconciliation: reconciliation ?? null
    };
  }
  async status() {
    const pending = (await this.state.storage.get("pending") ?? []).length;
    const lastError = await this.state.storage.get("lastError") ?? null;
    return {
      ok: true,
      connected: this.isOpen(),
      connecting: this.connecting !== null,
      connectedAt: this.connectedAt ? new Date(this.connectedAt).toISOString() : null,
      stopped: await this.isStopped(),
      pending,
      lastDonation: await this.state.storage.get("lastDonation") ?? null,
      lastError
    };
  }
  // ---------------------------------------------------------------- ì°ê²° ê´ë¦¬
  isOpen() {
    return this.ws?.readyState === WS_OPEN;
  }
  async isStopped() {
    return await this.state.storage.get("stopped") === true;
  }
  async setError(message) {
    await this.state.storage.put("lastError", { at: now(), message });
  }
  closeSocket(reason) {
    const ws = this.ws;
    this.ws = null;
    try {
      ws?.close(1e3, reason);
    } catch {
    }
  }
  async ensure() {
    if (await this.isStopped()) return;
    if (!this.isOpen()) await this.connect();
    if (await this.state.storage.getAlarm() === null) {
      await this.state.storage.setAlarm(Date.now() + ALARM_INTERVAL_MS);
    }
  }
  /** ëìì ì¬ë¬ ë² í¸ì¶ë¼ë ì¤ì  ì°ê²° ìëë íëë§ ì§íëë¤ */
  connect() {
    if (!this.connecting) {
      this.connecting = this.doConnect().finally(() => {
        this.connecting = null;
      });
    }
    return this.connecting;
  }
  async doConnect() {
    try {
      const payload = await this.fetchPayload();
      const resp = await fetch(`https://ws.toon.at/${payload}`, {
        headers: { Upgrade: "websocket" }
      });
      const ws = resp.webSocket;
      if (!ws) throw new Error(`WebSocket \uC5F0\uACB0 \uC2E4\uD328 (status ${resp.status})`);
      ws.addEventListener("message", (ev) => {
        void this.enqueue(() => this.onMessage(String(ev.data)));
      });
      const onGone = () => {
        if (this.ws !== ws) return;
        this.ws = null;
        void this.scheduleReconnect();
      };
      ws.addEventListener("close", onGone);
      ws.addEventListener("error", onGone);
      ws.accept();
      if (await this.isStopped()) {
        try {
          ws.close(1e3, "stopped");
        } catch {
        }
        return;
      }
      this.closeSocket("replaced");
      this.ws = ws;
      this.connectedAt = Date.now();
      await this.state.storage.delete("lastError");
    } catch (e) {
      await this.setError(errMsg(e));
    }
  }
  async fetchPayload() {
    const res = await fetch(this.env.ALERTBOX_URL, {
      headers: {
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36",
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "accept-language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7"
      },
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
    });
    const html = await res.text();
    const payload = extractPayload(html);
    if (!payload) {
      const around = [];
      let i = html.indexOf("payload");
      while (i !== -1 && around.length < 5) {
        around.push(html.slice(Math.max(0, i - 120), i + 200));
        i = html.indexOf("payload", i + 1);
      }
      await this.state.storage.put("lastHtml", {
        at: now(),
        status: res.status,
        length: html.length,
        malformed: html.includes("widget_malformed_url"),
        payloadCount: around.length,
        around,
        head: html.slice(0, 600)
      });
      throw new Error(
        `payload\uB97C \uCC3E\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4. (status ${res.status}, ${html.length}\uC790) /debug \uC5D0\uC11C \uC751\uB2F5\uC744 \uD655\uC778\uD558\uC138\uC694.`
      );
    }
    await this.state.storage.delete("lastHtml");
    return payload;
  }
  /** ëê¸°ë©´ 30ì´ë¥¼ ê¸°ë¤ë¦¬ì§ ìê³  1ì´ ë¤ ìëì¼ë¡ ë°ë¡ ì¬ì°ê²° */
  async scheduleReconnect() {
    if (await this.isStopped()) return;
    const target = Date.now() + RECONNECT_DELAY_MS;
    const current = await this.state.storage.getAlarm();
    if (current === null || current > target) {
      await this.state.storage.setAlarm(target);
    }
  }
  async alarm() {
    if (await this.isStopped()) return;
    try {
      if (this.isOpen()) {
        try {
          this.ws.send("#ping");
        } catch {
          this.closeSocket("ping failed");
        }
      }
      await this.enqueue(() => this.flushPending());
      if (!this.isOpen()) await this.connect();
    } finally {
      if (!await this.isStopped()) {
        await this.state.storage.setAlarm(Date.now() + ALARM_INTERVAL_MS);
      }
    }
  }
  // ---------------------------------------------------------------- ë©ìì§ ì²ë¦¬
  /**
   * blockConcurrencyWhile ëì  ìì²´ ì²´ì¸ì¼ë¡ ììë¥¼ ë³´ì¥íë¤.
   * ì¸ë¶ APIê° ëë ¤ë /status ë± ë¤ë¥¸ ìì²­ì ë§íì§ ìëë¤. ë°í Promiseë reject ëì§ ìëë¤.
   */
  enqueue(task) {
    const next = this.chain.then(task).catch(async (e) => {
      await this.setError(`\uCC98\uB9AC \uC911 \uC624\uB958: ${errMsg(e)}`).catch(() => {
      });
    });
    this.chain = next;
    return next;
  }
  async onMessage(raw) {
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }
    if (data?.code !== 101) return;
    const kept = await this.state.storage.get("raw") ?? [];
    kept.push({ at: now(), data });
    await this.state.storage.put("raw", kept.slice(-MAX_RAW_KEPT));
    const c = data.content ?? {};
    const name = c.name ?? c.account ?? "";
    const amount = Number(c.amount);
    const message = c.message ?? "";
    if (!Number.isInteger(amount) || amount <= 0) {
      await this.setError(
        `\uAE08\uC561\uC744 \uC77D\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4. /raw \uC5D0\uC11C \uC2E4\uC81C \uD544\uB4DC\uBA85\uC744 \uD655\uC778\uD558\uC138\uC694. (\uC77D\uC740 \uAC12: ${c.amount})`
      );
      return;
    }
    const roulette = extractRouletteList(data, c);
    const id = (await sha256Hex(JSON.stringify(data))).slice(0, 32);
    const pending = await this.state.storage.get("pending") ?? [];
    if (pending.some((p) => p.id === id) ||
        (await this.state.storage.get("dead") ?? []).some(p => p.id === id)) return;
    pending.push({
      id,
      name,
      amount,
      message,
      ...(roulette ? { roulette } : {}),
      firstAt: now(),
      attempts: 0
    });
    // 원래 ID를 유지한다. 오래된 대기를 버리지 않고, 넘친 새 건은 재처리 가능한 보류 목록에 보관한다.
    if (pending.length > MAX_PENDING) {
      const overflow = pending.pop();
      const dead = await this.state.storage.get("dead") ?? [];
      if (!dead.some(item => item.id === overflow.id)) {
        dead.push({ ...overflow, queueOverflow: true });
        await this.state.storage.put("dead", dead);
      }
    } else {
      await this.state.storage.put("pending", pending);
    }
    await this.flushPending();
  }
  /** ëê¸°ì´ ìììë¶í° ì ì¡. ì¼ìì  ì¤í¨ê° ëë©´ ê±°ê¸°ì ë©ì¶ê³  ë¤ì ìë ë ì¬ìë */
  async callBackend(receipts, body) {
    if (!this.env.DONATION_API_SECRET) throw new DeliveryAuthError("후원 전송 키 미설정");
    const url = new URL(this.env.STACK_API_URL);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
      throw new Error("후원 서버 주소 설정 확인");
    }
    if (receipts) url.pathname = url.pathname.replace(/\/$/, "") + "/receipts";
    const res = await fetch(url, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { "content-type": "application/json", "x-donation-key": this.env.DONATION_API_SECRET },
      body: JSON.stringify({ ...body, channel: this.env.CHANNEL })
    });
    const result = await res.json().catch(() => null);
    const message = `후원 API 응답 오류 (status ${res.status})`;
    if (res.status === 401 || res.status === 403 ||
        (res.status === 503 && result?.code === "donation_key_unavailable")) throw new DeliveryAuthError(message);
    if (!receipts && [400, 422].includes(res.status)) throw new PermanentError(message);
    if (!res.ok || result?.ok !== true || result.status === "disabled") throw new Error(message);
    return result;
  }
  async reconcile(pending, dead) {
    const storage = this.state.storage;
    const ids = [...new Set([...pending, ...dead].map(item => item.id)
      .filter(id => typeof id === "string" && /^[0-9a-f]{32}$/.test(id)))];
    const states = new Map();
    for (let i = 0; i < Math.max(1, ids.length); i += RECEIPT_BATCH) {
      const batch = ids.slice(i, i + RECEIPT_BATCH);
      const result = await this.callBackend(true, { ids: batch });
      if (!Array.isArray(result.states) || result.states.length !== batch.length ||
          result.states.some(state => !["processed", "held", "unseen"].includes(state))) {
        throw new Error("후원 장부 조회 응답 확인");
      }
      batch.forEach((id, j) => states.set(id, result.states[j]));
    }
    const summary = { checkedAt: now(), compared: ids.length, processed: 0, held: 0, ready: 0, review: 0 };
    const ready = [], review = [], handled = new Set();
    const inspect = (item, wasPending) => {
      if (handled.has(item.id) && states.has(item.id)) return;
      handled.add(item.id);
      const state = states.get(item.id);
      if (state === "processed") { summary.processed++; return; }
      const age = Date.now() - Date.parse(item.firstAt);
      const retryable = wasPending || item.queueOverflow === true || /\bstatus (401|403)\b/.test(item.lastError ?? "");
      if (state === "unseen" && retryable && age >= 0 && age < RECEIPT_WINDOW_MS && ready.length < MAX_PENDING) {
        ready.push(item);
        summary.ready++;
      } else {
        review.push(item);
        if (state === "held") summary.held++;
        else summary.review++;
      }
    };
    pending.forEach(item => inspect(item, true));
    dead.forEach(item => inspect(item, false));
    const update = { pending: ready, dead: review, deliveryAuthBlocked: false, receiptCheckedAt: Date.now() };
    if (pending.length || dead.length) update.reconciliation = summary;
    else if (!await storage.get("reconciliation")) update.reconciliation = summary;
    await storage.put(update);
    return ready;
  }
  async flushPending() {
    if (await this.isStopped()) return;
    const storage = this.state.storage;
    const pending = await storage.get("pending") ?? [];
    const dead = await storage.get("dead") ?? [];
    const checkedAt = await storage.get("receiptCheckedAt") ?? 0;
    if (!pending.length && Date.now() - checkedAt < RECEIPT_RECHECK_MS && !await storage.get("deliveryAuthBlocked")) return;
    let ready;
    try {
      ready = await this.reconcile(pending, dead);
    } catch (error) {
      if (error instanceof DeliveryAuthError) await storage.put("deliveryAuthBlocked", true);
      await this.setError(error instanceof DeliveryAuthError ? error.message : "후원 장부 대조 대기");
      return;
    }
    while (ready.length && !await this.isStopped()) {
      const item = ready[0];
      try {
        await this.send(item);
        ready.shift();
        await storage.put("pending", ready);
      } catch (error) {
        item.attempts = (item.attempts || 0) + 1;
        item.lastError = errMsg(error);
        if (error instanceof PermanentError) {
          const review = await storage.get("dead") ?? [];
          ready.shift();
          await storage.put({ pending: ready, dead: [...review, item] });
          continue;
        }
        await storage.put({ pending: ready, deliveryAuthBlocked: error instanceof DeliveryAuthError });
        await this.setError("후원 전송 재시도 대기");
        return;
      }
    }
  }
  async send(d) {
    const result = await this.callBackend(false, {
      amount: d.amount, id: d.id, name: d.name, message: d.message,
      ...(d.roulette ? { roulette: d.roulette } : {})
    });
    await this.state.storage.put("lastDonation", {
      at: now(),
      name: d.name,
      amount: d.amount,
      message: d.message,
      ...(d.roulette ? { roulette: d.roulette } : {}),
      result
    });
  }

}
const DASHBOARD_HTML = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>\uD6C4\uC6D0 \uC911\uACC4 \uC0C1\uD0DC</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;700&display=swap" rel="stylesheet">
<style>
:root {
  --bg: #F3F5F8;
  --surface: #FFFFFF;
  --line: #DCE1E8;
  --text: #1B2330;
  --muted: #5F6B7D;
  --coin: #B7860B;
  --live: #1F9D74;
  --warn: #C27A12;
  --down: #D14B42;
  --idle: #6B7587;
  --state: var(--idle);
  box-sizing: border-box;
  padding-top: env(safe-area-inset-top, 0px);
  padding-bottom: env(safe-area-inset-bottom, 0px);
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #161C26;
    --surface: #1F2733;
    --line: #2E3848;
    --text: #E9EDF3;
    --muted: #93A0B4;
    --coin: #F2C14E;
    --live: #4CC89A;
    --warn: #E9A23B;
    --down: #F07167;
    --idle: #8C98AB;
  }
}
*, *::before, *::after { box-sizing: inherit; }
html, body { margin: 0; }
body {
  background: var(--bg);
  color: var(--text);
  font-family: "IBM Plex Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif;
  font-size: 16px;
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
}
main {
  max-width: 760px;
  margin: 0 auto;
  padding: 28px 20px 56px;
}
button, input { font: inherit; color: inherit; }
button {
  cursor: pointer;
  border: 1px solid var(--line);
  background: var(--surface);
  padding: 8px 16px;
  border-radius: 8px;
  font-weight: 500;
}
button:hover { border-color: var(--muted); }
button:focus-visible, input:focus-visible { outline: 2px solid var(--state); outline-offset: 2px; }
button[disabled] { opacity: .5; cursor: default; }

/* \uC0C1\uD0DC \uB760: \uD398\uC774\uC9C0\uC5D0\uC11C \uC720\uC77C\uD558\uAC8C \uD06C\uAC8C \uC4F0\uB294 \uC694\uC18C */
.status {
  border-left: 6px solid var(--state);
  padding: 4px 0 4px 20px;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.status h1 {
  margin: 0;
  font-size: clamp(26px, 5vw, 36px);
  line-height: 1.2;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--state);
}
.status p { margin: 6px 0 0; color: var(--muted); max-width: 52ch; }
.status .pulse {
  display: inline-block;
  width: 12px; height: 12px;
  border-radius: 50%;
  background: var(--state);
  margin-right: 12px;
  vertical-align: 0.15em;
}
body[data-state="live"] .pulse { animation: beat 2s ease-out infinite; }
@keyframes beat {
  0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--live) 55%, transparent); }
  70%, 100% { box-shadow: 0 0 0 10px transparent; }
}
body[data-state="live"] { --state: var(--live); }
body[data-state="connecting"] { --state: var(--warn); }
body[data-state="down"] { --state: var(--down); }
body[data-state="stopped"], body[data-state="unknown"] { --state: var(--idle); }

.facts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1px;
  background: var(--line);
  border: 1px solid var(--line);
  border-radius: 10px;
  overflow: hidden;
  margin: 28px 0 0;
}
.facts div { background: var(--surface); padding: 14px 16px; }
.facts dt { color: var(--muted); font-size: 14px; }
.facts dd { margin: 2px 0 0; font-size: 20px; font-weight: 700; font-variant-numeric: tabular-nums; }
.facts dd.alert { color: var(--down); }

.error {
  margin-top: 16px;
  padding: 12px 16px;
  border: 1px solid color-mix(in srgb, var(--down) 45%, var(--line));
  border-radius: 10px;
  background: color-mix(in srgb, var(--down) 8%, var(--surface));
}
.error strong { display: block; color: var(--down); font-weight: 700; }
.error span { color: var(--muted); font-size: 14px; }

h2 {
  font-size: 18px;
  margin: 40px 0 8px;
  font-weight: 700;
  display: flex;
  justify-content: space-between;
  align-items: baseline;
}
h2 small { font-weight: 400; color: var(--muted); font-size: 14px; }

.feed { list-style: none; margin: 0; padding: 0; }
.feed li {
  display: grid;
  grid-template-columns: 76px 1fr auto;
  column-gap: 16px;
  padding: 14px 8px;
  border-bottom: 1px solid var(--line);
  border-radius: 6px;
}
.feed time { color: var(--muted); font-size: 14px; font-variant-numeric: tabular-nums; padding-top: 3px; }
.feed .who { font-weight: 500; overflow-wrap: anywhere; }
.feed .amt {
  font-weight: 700;
  font-size: 20px;
  color: var(--coin);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.feed .msg { grid-column: 2 / 4; color: var(--muted); margin-top: 2px; overflow-wrap: anywhere; white-space: pre-wrap; }
.feed li.fresh { animation: arrive 2.4s ease-out; }
@keyframes arrive {
  from { background: color-mix(in srgb, var(--coin) 22%, transparent); }
  to { background: transparent; }
}
.empty { color: var(--muted); padding: 16px 8px; }

.filter-bar {
  display: flex;
  gap: 8px;
  margin: 12px 0 16px;
  overflow-x: auto;
  padding-bottom: 4px;
  -webkit-overflow-scrolling: touch;
}
.filter-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  font-size: 14px;
  font-weight: 500;
  border: 1px solid var(--line);
  border-radius: 20px;
  background: var(--surface);
  color: var(--muted);
  cursor: pointer;
  white-space: nowrap;
  transition: all .15s ease;
}
.filter-btn:hover {
  border-color: var(--muted);
  color: var(--text);
}
.filter-btn.active {
  background: var(--text);
  color: var(--bg);
  border-color: var(--text);
  font-weight: 700;
}
.filter-btn .count {
  font-size: 12px;
  padding: 1px 6px;
  border-radius: 10px;
  background: color-mix(in srgb, currentColor 16%, transparent);
}
.badge {
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 4px;
  vertical-align: 0.1em;
  margin-right: 6px;
  line-height: 1.2;
}
.badge-normal {
  background: color-mix(in srgb, var(--muted) 16%, transparent);
  color: var(--muted);
}
.badge-video {
  background: #3b82f620;
  color: #2563eb;
  border: 1px solid #3b82f640;
}
.badge-roulette {
  background: #f59e0b20;
  color: #d97706;
  border: 1px solid #f59e0b40;
}
.badge-luckybox {
  background: #ec489920;
  color: #db2777;
  border: 1px solid #ec489940;
}
@media (prefers-color-scheme: dark) {
  .badge-video { color: #60a5fa; border-color: #3b82f660; }
  .badge-roulette { color: #fbbf24; border-color: #f59e0b60; }
  .badge-luckybox { color: #f472b6; border-color: #ec489960; }
}

.queue li { grid-template-columns: 1fr auto; }
.queue .msg { grid-column: 1 / 3; }

.keyform {
  margin-top: 28px;
  padding: 20px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 10px;
}
.keyform label { display: block; font-weight: 500; margin-bottom: 8px; }
.keyform .row { display: flex; gap: 8px; }
.keyform input {
  flex: 1; min-width: 0;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--bg);
}
.keyform p { margin: 10px 0 0; color: var(--muted); font-size: 14px; }
.keyform p.bad { color: var(--down); }

footer {
  margin-top: 40px;
  color: var(--muted);
  font-size: 14px;
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
footer button { padding: 4px 10px; font-size: 14px; }
[hidden] { display: none !important; }

@media (max-width: 560px) {
  .status { flex-direction: column; }
  .facts { grid-template-columns: 1fr; }
  .feed li { grid-template-columns: 1fr auto; }
  .feed time { grid-column: 1 / 3; padding: 0; }
  .feed .msg { grid-column: 1 / 3; }
}
@media (prefers-reduced-motion: reduce) {
  .pulse, .feed li.fresh { animation: none !important; }
}
</style>
</head>
<body data-state="unknown">
<main>
  <section class="status" aria-live="polite">
    <div>
      <h1><span class="pulse" aria-hidden="true"></span><span id="headline">\uC0C1\uD0DC\uB97C \uBD88\uB7EC\uC624\uB294 \uC911\uC785\uB2C8\uB2E4</span></h1>
      <p id="subline"></p>
    </div>
    <button id="toggle" hidden></button>
  </section>

  <form class="keyform" id="keyform" hidden>
    <label for="keyinput">\uAD00\uB9AC \uD0A4</label>
    <div class="row">
      <input id="keyinput" type="password" autocomplete="current-password" placeholder="CONTROL_SECRET \uAC12">
      <button type="submit">\uC800\uC7A5</button>
    </div>
    <p id="keyhint">\uD0A4\uB294 \uC774 \uBE0C\uB77C\uC6B0\uC800\uC5D0\uB9CC \uC800\uC7A5\uB429\uB2C8\uB2E4.</p>
  </form>

  <div id="board" hidden>
    <dl class="facts">
      <div><dt>\uC5F0\uACB0 \uC720\uC9C0</dt><dd id="uptime">-</dd></div>
      <div><dt>\uC804\uC1A1 \uB300\uAE30</dt><dd id="pending">-</dd></div>
      <div><dt>\uB9C8\uC9C0\uB9C9 \uC804\uC1A1</dt><dd id="lastsent">-</dd></div>
    </dl>

    <div class="error" id="error" hidden>
      <strong id="errmsg"></strong>
      <span id="errat"></span>
    </div>

    <h2>최근 후원 <small id="feedcount">최근 후원 목록</small></h2>
    <div class="filter-bar" id="filters">
      <button type="button" class="filter-btn active" data-filter="all">전체 <span class="count" id="count-all">0</span></button>
      <button type="button" class="filter-btn" data-filter="normal">일반후원 <span class="count" id="count-normal">0</span></button>
      <button type="button" class="filter-btn" data-filter="video">영상후원 <span class="count" id="count-video">0</span></button>
      <button type="button" class="filter-btn" data-filter="roulette">룰렛후원 <span class="count" id="count-roulette">0</span></button>
      <button type="button" class="filter-btn" data-filter="luckybox">럭키박스 <span class="count" id="count-luckybox">0</span></button>
    </div>
    <ul class="feed" id="feed"></ul>

    <div id="queuebox" hidden>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <h2 style="margin:0;">\uC804\uC1A1\uB418\uC9C0 \uC54A\uC740 \uD6C4\uC6D0</h2>
        <button id="clearqueue" type="button" style="color:var(--down);border-color:var(--down);font-size:14px;padding:4px 10px;">\uB300\uAE30\uC5F4 \uBE44\uC6B0\uAE30</button>
      </div>
      <ul class="feed queue" id="queue"></ul>
    </div>
  </div>

  <footer>
    <span id="refresh">-</span>
    <button id="changekey" type="button" hidden>\uD0A4 \uBCC0\uACBD</button>
  </footer>
</main>

<script>
(function () {
  var KEY_NAME = "toonation-control-key";
  var POLL_MS = 3000;
  var key = null;
  try { key = localStorage.getItem(KEY_NAME); } catch (e) {}

  var $ = function (id) { return document.getElementById(id); };
  var last = null;          // \uB9C8\uC9C0\uB9C9\uC73C\uB85C \uBC1B\uC740 /overview \uC751\uB2F5
  var lastOkAt = 0;
  var netError = null;
  var seen = null;          // \uC774\uBBF8 \uD654\uBA74\uC5D0 \uADF8\uB9B0 \uD6C4\uC6D0 (\uC0C8 \uD6C4\uC6D0 \uAC15\uC870\uC6A9)
  var timer = null;
  var busy = false;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text; // \uD6C4\uC6D0 \uBA54\uC2DC\uC9C0\uB294 \uD56D\uC0C1 textContent\uB85C (HTML \uC8FC\uC785 \uBC29\uC9C0)
    return n;
  }

  function won(v) {
    var n = Number(v);
    return isFinite(n) ? n.toLocaleString("ko-KR") + "\uC6D0" : String(v);
  }

  function clock(iso) {
    var d = new Date(iso);
    return isNaN(d) ? "-" : d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  }

  function duration(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    if (h > 0) return h + "\uC2DC\uAC04 " + m + "\uBD84";
    if (m > 0) return m + "\uBD84 " + sec + "\uCD08";
    return sec + "\uCD08";
  }

  function ago(iso) {
    var t = new Date(iso).getTime();
    if (isNaN(t)) return "-";
    var s = Math.floor((Date.now() - t) / 1000);
    if (s < 60) return "\uBC29\uAE08 \uC804";
    if (s < 3600) return Math.floor(s / 60) + "\uBD84 \uC804";
    if (s < 86400) return Math.floor(s / 3600) + "\uC2DC\uAC04 \uC804";
    return Math.floor(s / 86400) + "\uC77C \uC804";
  }

  function api(path, method) {
    return fetch(path, { method: method || "GET", headers: { "x-control-key": key || "" }, cache: "no-store" });
  }

  function showKeyForm(message, bad) {
    $("keyform").hidden = false;
    $("board").hidden = true;
    $("toggle").hidden = true;
    $("changekey").hidden = true;
    $("keyhint").textContent = message || "\uD0A4\uB294 \uC774 \uBE0C\uB77C\uC6B0\uC800\uC5D0\uB9CC \uC800\uC7A5\uB429\uB2C8\uB2E4.";
    $("keyhint").className = bad ? "bad" : "";
    document.body.dataset.state = "unknown";
    $("headline").textContent = "\uAD00\uB9AC \uD0A4\uAC00 \uD544\uC694\uD569\uB2C8\uB2E4";
    $("subline").textContent = "Worker\uC5D0 \uC124\uC815\uD55C CONTROL_SECRET \uAC12\uC744 \uC785\uB825\uD558\uC138\uC694.";
    $("keyinput").focus();
  }

  $("keyform").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var v = $("keyinput").value.trim();
    if (!v) return;
    key = v;
    try { localStorage.setItem(KEY_NAME, v); } catch (e) {}
    $("keyinput").value = "";
    $("keyform").hidden = true;
    poll();
  });

  $("changekey").addEventListener("click", function () {
    key = null;
    try { localStorage.removeItem(KEY_NAME); } catch (e) {}
    showKeyForm();
  });

  $("toggle").addEventListener("click", async function () {
    if (!last) return;
    var stopping = !last.status.stopped;
    if (stopping && !confirm("\uC815\uC9C0\uD558\uBA74 \uB2E4\uC2DC \uC2DC\uC791\uD560 \uB54C\uAE4C\uC9C0 \uD6C4\uC6D0\uC744 \uBC1B\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4. \uC815\uC9C0\uD560\uAE4C\uC694?")) return;
    var btn = $("toggle");
    btn.disabled = true;
    btn.textContent = stopping ? "\uC815\uC9C0\uD558\uB294 \uC911" : "\uC2DC\uC791\uD558\uB294 \uC911";
    try {
      var r = await api(stopping ? "/stop" : "/start", "POST");
      if (!r.ok) throw new Error("HTTP " + r.status);
    } catch (e) {
      alert((stopping ? "\uC815\uC9C0" : "\uC2DC\uC791") + "\uD558\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4: " + e.message);
    }
    btn.disabled = false;
    poll();
  });

  $("clearqueue").addEventListener("click", async function () {
    if (!confirm("\uC804\uC1A1 \uB300\uAE30\uC5F4\uC744 \uBAA8\uB450 \uBE44\uC6B0\uC2DC\uACA0\uC2B5\uB2C8\uAE4C? \uB300\uAE30 \uC911\uC778 \uD6C4\uC6D0\uC774 \uC2A4\uD0DD\uC5D0 \uBC18\uC601\uB418\uC9C0 \uC54A\uACE0 \uC0AD\uC81C\uB429\uB2C8\uB2E4.")) return;
    var btn = $("clearqueue");
    btn.disabled = true;
    try {
      var r = await api("/clear-pending", "POST");
      if (!r.ok) throw new Error("HTTP " + r.status);
      var data = await r.json();
      alert((data.cleared || 0) + "\uAC74\uC758 \uB300\uAE30 \uD6C4\uC6D0\uC744 \uBAA8\uB450 \uBE44\uC6E0\uC2B5\uB2C8\uB2E4.");
      poll();
    } catch (e) {
      alert("\uB300\uAE30\uC5F4\uC744 \uBE44\uC6B0\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4: " + e.message);
    }
    btn.disabled = false;
  });

  $("filters").addEventListener("click", function (ev) {
    var btn = ev.target.closest(".filter-btn");
    if (!btn) return;
    var f = btn.dataset.filter;
    if (!f || f === currentFilter) return;
    currentFilter = f;
    document.querySelectorAll(".filter-btn").forEach(function (b) {
      b.classList.toggle("active", b.dataset.filter === currentFilter);
    });
    if (last) renderFeed();
  });

  function stateOf(s) {
    if (s.stopped) return "stopped";
    if (s.connected) return "live";
    if (s.connecting) return "connecting";
    return "down";
  }

  var COPY = {
    live: ["\uD6C4\uC6D0\uC744 \uBC1B\uACE0 \uC788\uC2B5\uB2C8\uB2E4", "\uD22C\uB124\uC774\uC158\uC5D0 \uC5F0\uACB0\uB418\uC5B4 \uC788\uACE0, \uB4E4\uC5B4\uC624\uB294 \uD6C4\uC6D0\uC744 \uBC14\uB85C \uC804\uC1A1\uD569\uB2C8\uB2E4."],
    connecting: ["\uD22C\uB124\uC774\uC158\uC5D0 \uC5F0\uACB0\uD558\uB294 \uC911\uC785\uB2C8\uB2E4", "\uC7A0\uC2DC \uD6C4 \uC790\uB3D9\uC73C\uB85C \uC5F0\uACB0\uB429\uB2C8\uB2E4."],
    down: ["\uC5F0\uACB0\uC774 \uB04A\uACBC\uC2B5\uB2C8\uB2E4", "30\uCD08 \uC548\uC5D0 \uC790\uB3D9\uC73C\uB85C \uB2E4\uC2DC \uC5F0\uACB0\uD569\uB2C8\uB2E4. \uACC4\uC18D \uB04A\uACA8 \uC788\uC73C\uBA74 \uC544\uB798 \uC624\uB958\uB97C \uD655\uC778\uD558\uC138\uC694."],
    stopped: ["\uC815\uC9C0\uB418\uC5B4 \uC788\uC2B5\uB2C8\uB2E4", "\uC2DC\uC791\uC744 \uB204\uB974\uAE30 \uC804\uAE4C\uC9C0 \uD6C4\uC6D0\uC744 \uBC1B\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4."]
  };

  function renderStatus() {
    var s = last.status;
    var st = stateOf(s);
    document.body.dataset.state = st;
    $("headline").textContent = COPY[st][0];
    $("subline").textContent = COPY[st][1];
    document.title = COPY[st][0] + " | \uD6C4\uC6D0 \uC911\uACC4";

    var btn = $("toggle");
    btn.hidden = false;
    if (!btn.disabled) btn.textContent = s.stopped ? "\uC2DC\uC791" : "\uC815\uC9C0";

    $("uptime").textContent = s.connected && s.connectedAt ? duration(Date.now() - new Date(s.connectedAt).getTime()) : "-";
    $("pending").textContent = s.pending + "\uAC74";
    $("pending").className = s.pending > 0 ? "alert" : "";
    $("lastsent").textContent = s.lastDonation ? ago(s.lastDonation.at) : "\uC5C6\uC74C";

    if (s.lastError) {
      $("error").hidden = false;
      $("errmsg").textContent = s.lastError.message;
      $("errat").textContent = clock(s.lastError.at) + "\uC5D0 \uBC1C\uC0DD";
    } else {
      $("error").hidden = true;
    }
  }

  var currentFilter = "all";
  var TYPE_LABELS = {
    normal: "일반",
    video: "영상",
    roulette: "룰렛",
    luckybox: "럭키박스"
  };
  var TYPE_NAMES = {
    all: "전체",
    normal: "일반후원",
    video: "영상후원",
    roulette: "룰렛후원",
    luckybox: "럭키박스"
  };

  function classifyDonation(item) {
    var d = (item && item.data) || {};
    var c = d.content || {};

    var codeEx = Number(d.code_ex != null ? d.code_ex : c.code_ex);
    var code = Number(d.code != null ? d.code : c.code);

    // 1. 룰렛후원 (Roulette) - 투네이션 공식 식별 코드 700
    var hasRoulette = codeEx === 700 || code === 700 ||
      c.type === "roulette" || c.type === 700 || c.type === 2 ||
      (Array.isArray(d.roulette) && d.roulette.length > 0) ||
      (Array.isArray(c.roulette) && c.roulette.length > 0) ||
      (typeof d.roulette === "string" && d.roulette.trim().length > 0) ||
      (typeof c.roulette === "string" && c.roulette.trim().length > 0) ||
      c.roulette_item != null || c.roulette_name != null;
    if (hasRoulette) return "roulette";

    // 2. 영상후원 (Video) - 투네이션 코드 300
    var hasVideo = codeEx === 300 || code === 300 ||
      c.type === "video" || c.type === 300 || c.type === 1 ||
      (c.video_info != null && c.video_info !== "" && c.video_info !== false) ||
      (typeof c.video_length === "number" && c.video_length > 0) ||
      (c.video_begin != null && c.video_begin > 0) ||
      c.video_id != null;
    if (hasVideo) return "video";

    // 3. 럭키박스 (Luckybox) - 투네이션 코드 500
    var hasLuckybox = codeEx === 500 || code === 500 ||
      c.type === "luckybox" || c.type === 500 || c.type === 3 ||
      d.luckybox != null || c.luckybox != null || c.lucky_box != null ||
      c.box_name != null ||
      (c.title_info && typeof c.title_info.name === "string" && c.title_info.name.indexOf("럭키박스") !== -1);
    if (hasLuckybox) return "luckybox";

    // 4. 일반후원 (Normal / Text: 100 / Voice: 200)
    return "normal";
  }

  function formatRouletteResult(d, c) {
    d = d || {};
    c = c || {};

    var rObj = (c.roulette && typeof c.roulette === "object" && !Array.isArray(c.roulette)) ? c.roulette
      : (d.roulette && typeof d.roulette === "object" && !Array.isArray(d.roulette)) ? d.roulette
      : null;

    var name = "";
    var item = "";

    if (rObj) {
      name = rObj.name || rObj.title || rObj.roulette_name || "";
      if (rObj.conf && Array.isArray(rObj.conf.items) && typeof rObj.randomized_index === "number") {
        var it = rObj.conf.items[rObj.randomized_index];
        if (it && it.name) item = String(it.name).trim();
      }
      if (!item && (rObj.item || rObj.result || rObj.roulette_item)) {
        item = String(rObj.item || rObj.result || rObj.roulette_item).trim();
      }
    }

    var rList = Array.isArray(c.roulette) ? c.roulette
      : Array.isArray(d.roulette) ? d.roulette
      : null;
    if (rList && rList.length > 0) {
      var filtered = rList.map(function (v) { return String(v || "").trim(); }).filter(Boolean);
      if (filtered.length >= 2) return filtered.join(" - ");
      if (filtered.length === 1 && !item) item = filtered[0];
    }

    if (!name) {
      name = c.roulette_name || d.roulette_name || c.roulette_title || d.roulette_title || "";
    }
    if (!item) {
      item = c.roulette_item || d.roulette_item || c.roulette_result || d.roulette_result || "";
    }

    var msg = (typeof c.message === "string" && c.message.trim()) ? c.message.trim() : "";
    if ((!name || !item) && msg && (msg.indexOf("-") !== -1 || msg.indexOf(":") !== -1)) {
      var sep = msg.indexOf("-") !== -1 ? "-" : ":";
      var parts = msg.split(sep);
      if (parts.length >= 2) {
        if (!name) name = parts[0].trim();
        if (!item) item = parts.slice(1).join(" - ").trim();
      }
    }

    if (name && item) {
      return name + " - " + item;
    }
    if (item) return item;
    if (name) return name;
    return null;
  }

  function cleanRouletteText(str) {
    var s = String(str || "");
    var out = "";
    for (var i = 0; i < s.length; i++) {
      var code = s.charCodeAt(i);
      if (code > 32 && code !== 45 && code !== 58 && code !== 95) {
        out += s.charAt(i);
      }
    }
    return out;
  }

  function donationRow(item, fresh) {
    var c = (item.data && item.data.content) || {};
    var type = classifyDonation(item);
    var li = el("li", fresh ? "fresh" : "");
    li.dataset.type = type;
    li.appendChild(el("time", null, clock(item.at)));

    var whoSpan = el("span", "who");
    var badgeLabel = TYPE_LABELS[type] || "일반";
    whoSpan.appendChild(el("span", "badge badge-" + type, badgeLabel));
    whoSpan.appendChild(document.createTextNode(c.name || c.account || "익명"));
    li.appendChild(whoSpan);

    li.appendChild(el("span", "amt", won(c.amount)));

    var msgParts = [];
    if (c.video_info && c.video_info.title) {
      msgParts.push("🎬 " + c.video_info.title);
    }
    var rResult = formatRouletteResult(item.data, c);
    if (rResult) {
      msgParts.push("결과: " + rResult);
    }
    var rawMsg = (typeof c.message === "string") ? c.message.trim() : "";
    if (rawMsg) {
      var isDupRoulette = false;
      if (rResult) {
        var rNorm = cleanRouletteText(rResult);
        var mNorm = cleanRouletteText(rawMsg);
        if (mNorm === rNorm || mNorm === ("결과" + rNorm) || mNorm === ("룰렛" + rNorm)) {
          isDupRoulette = true;
        }
      }
      if (!isDupRoulette) {
        msgParts.push(rawMsg);
      }
    }
    if (msgParts.length > 0) {
      li.appendChild(el("span", "msg", msgParts.join(String.fromCharCode(10))));
    }
    return li;
  }

  function renderFeed() {
    var rawItems = (last.raw || []).slice().reverse();
    var feed = $("feed");
    var keyOf = function (it) { return it.at + "|" + JSON.stringify(it.data && it.data.content); };
    var firstRender = seen === null;
    var nextSeen = {};

    var counts = { all: rawItems.length, normal: 0, video: 0, roulette: 0, luckybox: 0 };
    rawItems.forEach(function (it) {
      var t = classifyDonation(it);
      if (counts[t] != null) counts[t]++;
      var k = keyOf(it);
      nextSeen[k] = true;
    });

    $("count-all").textContent = counts.all;
    $("count-normal").textContent = counts.normal;
    $("count-video").textContent = counts.video;
    $("count-roulette").textContent = counts.roulette;
    $("count-luckybox").textContent = counts.luckybox;

    var filtered = currentFilter === "all"
      ? rawItems
      : rawItems.filter(function (it) { return classifyDonation(it) === currentFilter; });

    var cntElem = $("feedcount");
    if (cntElem) {
      cntElem.textContent = currentFilter === "all"
        ? "총 " + rawItems.length + "건"
        : TYPE_NAMES[currentFilter] + " " + filtered.length + "건 (전체 " + rawItems.length + "건 중)";
    }

    feed.replaceChildren();
    if (rawItems.length === 0) {
      feed.appendChild(el("li", "empty", "아직 받은 후원이 없습니다. 투네이션에서 테스트 알림을 보내 확인해 보세요."));
    } else if (filtered.length === 0) {
      feed.appendChild(el("li", "empty", TYPE_NAMES[currentFilter] + " 내역이 없습니다."));
    } else {
      filtered.forEach(function (it) {
        var k = keyOf(it);
        feed.appendChild(donationRow(it, !firstRender && !seen[k]));
      });
    }
    seen = nextSeen;
  }

  function renderQueue() {
    var rows = [];
    (last.pending || []).forEach(function (p) {
      rows.push([p, "\uC7AC\uC2DC\uB3C4 \uB300\uAE30 " + p.attempts + "\uD68C" + (p.lastError ? ", " + p.lastError : "")]);
    });
    (last.dead || []).slice().reverse().forEach(function (p) {
      rows.push([p, "\uC804\uC1A1 \uD3EC\uAE30: " + (p.lastError || "\uC54C \uC218 \uC5C6\uB294 \uC624\uB958")]);
    });
    $("queuebox").hidden = rows.length === 0;
    var q = $("queue");
    q.replaceChildren();
    rows.forEach(function (r) {
      var li = el("li");
      li.appendChild(el("span", "who", r[0].name || "\uC775\uBA85"));
      li.appendChild(el("span", "amt", won(r[0].amount)));
      li.appendChild(el("span", "msg", r[1]));
      q.appendChild(li);
    });
  }

  function renderRefresh() {
    var t;
    if (netError) t = "Worker\uC5D0 \uC5F0\uACB0\uD558\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4 (" + netError + "). \uC790\uB3D9\uC73C\uB85C \uB2E4\uC2DC \uC2DC\uB3C4\uD569\uB2C8\uB2E4.";
    else if (lastOkAt) t = Math.floor((Date.now() - lastOkAt) / 1000) + "\uCD08 \uC804 \uAC31\uC2E0";
    else t = "-";
    $("refresh").textContent = t;
  }

  async function poll() {
    clearTimeout(timer);
    if (!key) { showKeyForm(); return; }
    if (busy) return;
    busy = true;
    try {
      var r = await api("/overview");
      if (r.status === 401) {
        showKeyForm("\uD0A4\uAC00 \uB9DE\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4. Worker\uC5D0 \uC124\uC815\uD55C CONTROL_SECRET \uAC12\uC744 \uB2E4\uC2DC \uD655\uC778\uD558\uC138\uC694.", true);
        busy = false;
        return;
      }
      if (!r.ok) throw new Error("HTTP " + r.status);
      last = await r.json();
      netError = null;
      lastOkAt = Date.now();
      $("keyform").hidden = true;
      $("board").hidden = false;
      $("changekey").hidden = false;
      renderStatus();
      renderFeed();
      renderQueue();
    } catch (e) {
      netError = e.message || String(e);
    }
    busy = false;
    renderRefresh();
    if (!document.hidden) timer = setTimeout(poll, POLL_MS);
  }

  // 1\uCD08\uB9C8\uB2E4 \uC5F0\uACB0 \uC2DC\uAC04\uACFC \uAC31\uC2E0 \uD45C\uC2DC\uB9CC \uB2E4\uC2DC \uADF8\uB9BC (\uC694\uCCAD \uC5C6\uC74C)
  setInterval(function () {
    if (last && !$("board").hidden) renderStatus();
    renderRefresh();
  }, 1000);

  // \uD0ED\uC774 \uAC00\uB824\uC838 \uC788\uC73C\uBA74 \uC694\uCCAD\uC744 \uBA48\uCDC4\uB2E4\uAC00 \uB2E4\uC2DC \uBCF4\uC774\uBA74 \uC989\uC2DC \uAC31\uC2E0
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) poll();
    else clearTimeout(timer);
  });

  poll();
})();
<\/script>
</body>
</html>
`;
export {
  ToonationListener,
  claude_default as default
};
