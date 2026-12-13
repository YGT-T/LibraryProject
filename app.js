let kitaplar = [];
let duzenlenenIsbn = null;

const kitapForm = document.getElementById('kitapForm');
const isbnInput = document.getElementById('isbn');
const kitapAdiInput = document.getElementById('kitapAdi');
const yazarInput = document.getElementById('yazar');
const sayfaInput = document.getElementById('sayfa');
const stokInput = document.getElementById('stok');
const kaydetBtn = document.getElementById('kaydetBtn');
const iptalBtn = document.getElementById('iptalBtn');
const aramaInput = document.getElementById('aramaInput');
const yenileBtn = document.getElementById('yenileBtn');
const tabloGovde = document.getElementById('tabloGovde');
const toplamKayit = document.getElementById('toplamKayit');
const toplamStok = document.getElementById('toplamStok');
const durumRozeti = document.getElementById('durumRozeti');
const hataKutusu = document.getElementById('hataKutusu');

function hataGoster(mesaj) {
  if (!mesaj) {
    hataKutusu.classList.add('hidden');
    hataKutusu.textContent = '';
    return;
  }
  hataKutusu.textContent = mesaj;
  hataKutusu.classList.remove('hidden');
}

function durumGuncelle(bagli, mesaj) {
  durumRozeti.textContent = mesaj;
  if (bagli) {
    durumRozeti.className = 'text-xs px-2.5 py-0.5 rounded-full bg-[#EAF2EE] text-[#1E4D3B] border border-[#C6DDD1]';
  } else {
    durumRozeti.className = 'text-xs px-2.5 py-0.5 rounded-full bg-[#F7EAEA] text-[#7C2D2D] border border-[#E5C6C6]';
  }
}

async function verileriGetir() {
  hataGoster('');
  try {
    const yanit = await fetch('/api/kitaplar');
    const veri = await yanit.json();
    if (!yanit.ok) throw new Error(veri.error || 'Veriler alınamadı.');
    kitaplar = veri;
    durumGuncelle(true, 'SQL Server: Bağlı');
    tabloyuCiz();
  } catch (err) {
    durumGuncelle(false, 'Bağlantı Hatası');
    hataGoster('Sunucuya bağlanılamadı. "node server.js" çalıştığından emin olun. (' + err.message + ')');
  }
}

function tabloyuCiz() {
  const aranan = aramaInput.value.trim().toLowerCase();
  tabloGovde.innerHTML = '';

  const filtrelenmis = kitaplar.filter((kitap) =>
    kitap.isbn.toLowerCase().includes(aranan) ||
    kitap.kitapAdi.toLowerCase().includes(aranan) ||
    kitap.yazar.toLowerCase().includes(aranan)
  );

  if (filtrelenmis.length === 0) {
    tabloGovde.innerHTML = `
      <tr>
        <td colspan="7" class="text-center py-6 text-[#7A817C]">Kayıt bulunamadı.</td>
      </tr>
    `;
  } else {
    filtrelenmis.forEach((kitap, sira) => {
      const tr = document.createElement('tr');
      tr.className = 'satir-animasyon';
      tr.innerHTML = `
        <td class="text-center text-[#7A817C]">${sira + 1}</td>
        <td class="font-mono text-xs">${kitap.isbn}</td>
        <td class="font-medium">${kitap.kitapAdi}</td>
        <td>${kitap.yazar}</td>
        <td class="text-right">${kitap.sayfa}</td>
        <td class="text-right font-semibold">${kitap.stok}</td>
        <td class="text-center space-x-1">
          <button onclick="satirDuzenle('${kitap.isbn}')" class="px-2 py-1 text-xs bg-[#F9EFE7] text-[#B46934] hover:bg-[#F0DEC9] rounded">Düzenle</button>
          <button onclick="satirSil('${kitap.isbn}')" class="px-2 py-1 text-xs bg-[#F7EAEA] text-[#7C2D2D] hover:bg-[#EED5D5] rounded">Sil</button>
        </td>
      `;
      tabloGovde.appendChild(tr);
    });
  }

  toplamKayit.textContent = `Toplam Kayıt: ${filtrelenmis.length}`;
  const stokToplami = filtrelenmis.reduce((toplam, item) => toplam + Number(item.stok), 0);
  toplamStok.textContent = `Toplam Stok: ${stokToplami}`;
}

function formuTemizle() {
  kitapForm.reset();
  duzenlenenIsbn = null;
  isbnInput.disabled = false;
  kaydetBtn.textContent = 'Ekle';
  iptalBtn.classList.add('hidden');
}

kitapForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  hataGoster('');

  const payload = {
    isbn: isbnInput.value.trim(),
    kitapAdi: kitapAdiInput.value.trim(),
    yazar: yazarInput.value.trim(),
    sayfa: Number(sayfaInput.value),
    stok: Number(stokInput.value)
  };

  try {
    const url = duzenlenenIsbn ? `/api/kitaplar/${encodeURIComponent(duzenlenenIsbn)}` : '/api/kitaplar';
    const method = duzenlenenIsbn ? 'PUT' : 'POST';

    const yanit = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const sonuc = await yanit.json();
    if (!yanit.ok) throw new Error(sonuc.error || 'İşlem başarısız.');

    formuTemizle();
    await verileriGetir();
  } catch (err) {
    hataGoster(err.message);
  }
});

window.satirDuzenle = function (isbn) {
  const secilen = kitaplar.find((k) => k.isbn === isbn);
  if (!secilen) return;

  isbnInput.value = secilen.isbn;
  isbnInput.disabled = true;
  kitapAdiInput.value = secilen.kitapAdi;
  yazarInput.value = secilen.yazar;
  sayfaInput.value = secilen.sayfa;
  stokInput.value = secilen.stok;

  duzenlenenIsbn = isbn;
  kaydetBtn.textContent = 'Güncelle';
  iptalBtn.classList.remove('hidden');
  kitapAdiInput.focus();
};

window.satirSil = async function (isbn) {
  hataGoster('');
  try {
    const yanit = await fetch(`/api/kitaplar/${encodeURIComponent(isbn)}`, { method: 'DELETE' });
    const sonuc = await yanit.json();
    if (!yanit.ok) throw new Error(sonuc.error || 'Silme başarısız.');

    if (duzenlenenIsbn === isbn) {
      formuTemizle();
    }
    await verileriGetir();
  } catch (err) {
    hataGoster(err.message);
  }
};

iptalBtn.addEventListener('click', formuTemizle);
aramaInput.addEventListener('input', tabloyuCiz);
yenileBtn.addEventListener('click', verileriGetir);

verileriGetir();
