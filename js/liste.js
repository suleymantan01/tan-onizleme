// Hasat listesi penceresi + form (form henüz bir servise bağlı değil; README'deki "Form" adımı).
{
  const dlg = document.getElementById("liste");
  document.addEventListener("click", e => {
    if (e.target.closest('a[href="#liste"]')) { e.preventDefault(); dlg.showModal(); }
    if (e.target.closest(".kapat") || e.target === dlg) dlg.close();
  });
  const form = document.getElementById("form");
  form.addEventListener("submit", e => {
    e.preventDefault();
    if (!form.ad.value.trim() || !form.iletisim.value.trim()) { (form.ad.value.trim() ? form.iletisim : form.ad).focus(); return; }
    document.getElementById("thanks").hidden = false;
    form.reset();
  });
}

// Mobil menü
{
  const btn = document.querySelector(".menu-btn"), list = document.getElementById("menu-liste");
  if (btn) {
    btn.addEventListener("click", () => { const open = list.classList.toggle("acik"); btn.setAttribute("aria-expanded", open); });
    list.addEventListener("click", e => { if (e.target.closest("a")) { list.classList.remove("acik"); btn.setAttribute("aria-expanded", false); } });
  }
}

// Süreli bölümler: data-bitis="YYYY-AA-GG" günü geldiğinde gizlenir (ör. Ramazan bandı)
{ const bugun = new Date().toISOString().slice(0, 10);
  document.querySelectorAll("[data-bitis]").forEach(el => { if (bugun >= el.dataset.bitis) el.hidden = true; }); }
