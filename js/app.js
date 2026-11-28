/* ============ CONFIGURAÇÃO ============
   Checkout hospedado pela SyncPayments. */
const OPCOES = [
  { v: 10.99, sub: "", badge: "" },
  { v: 18.99, sub: "", badge: "Mais escolhido" },
  { v: 26.99, sub: "", badge: "" },
  { v: 49.99, sub: "", badge: "" },
];
const VALOR_PADRAO = 10.99;
const LINKS_PAGAMENTO = {
  "10.99": "https://link.syncpayments.com.br/qW0IWG",
  "18.99": "https://link.syncpayments.com.br/Cx490h",
  "26.99": "https://link.syncpayments.com.br/CyOcfB",
  "49.99": "https://link.syncpayments.com.br/LzPUXW",
};
const IMPACTO = {
  10.99: "",
  18.99: "",
  26.99: "",
  49.99: "",
};
/* ====================================== */

const brl = v => "R$ " + Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const $ = id => document.getElementById(id);
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "x" + Date.now() + Math.random().toString(16).slice(2));

OPCOES.forEach(item => {
  const l = document.createElement("label");
  l.className = "val";
  l.innerHTML =
    (item.badge ? '<span class="badge-val">' + item.badge + "</span>" : "") +
    '<input type="radio" name="valor" id="v' + item.v + '" value="' + item.v + '"' +
    (item.v === VALOR_PADRAO ? " checked" : "") + '>' +
    '<span class="q">' + brl(item.v) + "</span>" +
    '<span class="r">' + item.sub + "</span>";
  $("vals").appendChild(l);
});

const valor = () => {
  const c = document.querySelector('input[name="valor"]:checked');
  return c ? Number(c.value) : VALOR_PADRAO;
};

function render() {
  const v = valor();
  const ok = Boolean(LINKS_PAGAMENTO[v.toFixed(2)]);
  $("sum-n").textContent = brl(v);
  $("sum-l").textContent = IMPACTO[v] || "";
  if ($("btn-txt")) $("btn-txt").textContent = ok ? "Continuar para pagamento" : "Escolha uma opção";
  $("btn-t").disabled = !ok;
}

$("e1").addEventListener("change", e => {
  if (e.target.name === "valor") render();
});
render();

try {
  const savedEmail = localStorage.getItem("gc_email");
  if (savedEmail && $("f-email") && !$("f-email").value) $("f-email").value = savedEmail;
  const g = localStorage.getItem("gc_guia");
  if (g && g.indexOf("/guia?id=") === 0) {
    $("ja").href = g;
    $("ja").textContent = "Abrir meu guia";
  }
} catch (e) {}

/* ---- etapas ---- */
let poll, pixAtivo = null, idem = uuid();
function ir(id) {
  clearInterval(poll);
  if (id !== "e3") pixAtivo = null;
  ["e1", "e3", "e4"].forEach(e => { if ($(e)) $(e).hidden = e !== id; });
  if (id === "e3") {
    const payEl = $("pay");
    if (payEl && payEl.scrollIntoView) payEl.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}
document.querySelectorAll("[data-ir]").forEach(b => b.addEventListener("click", () => {
  try { localStorage.removeItem("gc_pending_pix"); } catch (e) {}
  idem = uuid();
  ir(b.dataset.ir);
}));

function fingerprint() {
  try {
    let f = localStorage.getItem("gc_fp");
    if (!f) { f = "fp_" + uuid(); localStorage.setItem("gc_fp", f); }
    return f;
  } catch (e) { return window.__fp || (window.__fp = "fp_" + uuid()); }
}

function erro(msg) {
  const el = $("e1-erro");
  if (!el) return;
  el.textContent = msg;
  el.hidden = !msg;
  if ($("e1-alt")) $("e1-alt").hidden = true;
}

$("e1").addEventListener("submit", e => {
  e.preventDefault();
  erro("");
  const v = valor();
  const link = LINKS_PAGAMENTO[v.toFixed(2)];
  if (!link) return erro("Escolha uma das opções disponíveis para continuar.");

  const email = ($("f-email").value || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    $("f-email").focus();
    return erro("Digite um e-mail válido para continuar.");
  }

  try {
    localStorage.setItem("gc_email", email);
    localStorage.setItem("gc_checkout_valor", v.toFixed(2));
  } catch (e) {}

  const b = $("btn-t");
  b.disabled = true;
  const txt = $("btn-txt");
  if (txt) txt.textContent = "Abrindo checkout seguro…";
  window.location.href = link;
});

function dispararPurchaseBrowser(evId, val) {
  try {
    const chave = "gc_pix_" + evId;
    if (!localStorage.getItem(chave) && typeof fbq === "function") {
      localStorage.setItem(chave, "1");
      fbq("track", "Purchase", { value: Number(val) || 4.9, currency: "BRL", content_name: "Guia Caramelo", content_type: "product" }, { eventID: evId });
    }
  } catch (e) {}
}

async function checarPix(p) {
  if (!p || !p.id) return;
  try {
    const r = await fetch("/api/status?id=" + encodeURIComponent(p.id));
    const j = await r.json();
    if (j.status === "paid") {
      clearInterval(poll);
      pixAtivo = null;
      const evId = j.eventId || p.eventId || p.id;
      const val = j.valor || p.valor || 4.9;
      const url = "/guia?id=" + encodeURIComponent(p.id) + "&valor=" + encodeURIComponent(val) + "&ev=" + encodeURIComponent(evId);
      $("e4-abrir").href = url;
      try {
        localStorage.setItem("gc_guia", url);
        localStorage.removeItem("gc_pending_pix");
      } catch (e) {}
      dispararPurchaseBrowser(evId, val);
      idem = uuid();
      ir("e4");
    } else if (["refused", "blocked", "canceled"].includes(j.status)) {
      clearInterval(poll);
      pixAtivo = null;
      try { localStorage.removeItem("gc_pending_pix"); } catch (e) {}
      $("e3-st").textContent = "O Pix não foi concluído. Volte e tente novamente.";
    }
  } catch (e) {}
}

function mostrarPix(p) {
  const evId = p.eventId || p.id;
  try {
    const icChave = "gc_ic_" + evId;
    if (!localStorage.getItem(icChave) && typeof fbq === "function") {
      localStorage.setItem(icChave, "1");
      fbq("track", "InitiateCheckout", { value: p.valor, currency: "BRL", content_name: "Guia Caramelo", content_type: "product" }, { eventID: "ic_" + evId });
    }
    localStorage.setItem("gc_pending_pix", JSON.stringify({ id: p.id, eventId: evId, valor: p.valor, qrCode: p.qrCode, expira: p.expira, ts: Date.now() }));
  } catch (e) {}
  if (typeof qrcode === "function" && p.qrCode) {
    const qr = qrcode(0, "M");
    qr.addData(p.qrCode);
    qr.make();
    $("qr").innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    $("qr").hidden = false;
  } else {
    $("qr").hidden = true;
  }
  $("pix-cod").value = p.qrCode || "";
  $("e3-v").textContent = "Valor: " + brl(p.valor) + ".";
  $("e3-st").textContent = "Aguardando a confirmação da sua ajuda…";
  const exp = p.expira ? new Date(String(p.expira).replace(" ", "T")) : null;
  $("e3-exp").textContent = exp && !isNaN(exp) ? "Este código vale até " + exp.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) + "." : "";
  ir("e3");
  pixAtivo = p;
  void checarPix(p);
  poll = setInterval(() => { void checarPix(p); }, 3000);
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && pixAtivo) void checarPix(pixAtivo);
});
window.addEventListener("focus", () => {
  if (pixAtivo) void checarPix(pixAtivo);
});



function copiarCodigoPix() {
  const cod = $("pix-cod").value;
  const b1 = $("pix-copiar");
  const b2 = $("pix-copiar-txt");
  const aviso = (t1, t2) => {
    if (b1) b1.textContent = t1;
    if (b2) b2.textContent = t2;
    setTimeout(() => {
      if (b1) b1.textContent = "Copiar";
      if (b2) b2.textContent = "Copiar código Pix (Copia e Cola)";
    }, 2200);
  };
  const sel = () => {
    $("pix-cod").select();
    aviso("Selecionado", "Código selecionado! Copie agora");
  };
  try {
    navigator.clipboard.writeText(cod).then(() => aviso("Copiado!", "Código Pix copiado! Abra o app do seu banco"), sel);
  } catch (e) {
    sel();
  }
}

if ($("pix-copiar")) $("pix-copiar").addEventListener("click", copiarCodigoPix);
if ($("pix-copiar-top")) $("pix-copiar-top").addEventListener("click", copiarCodigoPix);

if ("IntersectionObserver" in window && $("sticky-cta") && $("pay")) {
  const io = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      $("sticky-cta").classList.toggle("hide", entry.isIntersecting);
    });
  }, { threshold: 0.15 });
  io.observe($("pay"));
}
