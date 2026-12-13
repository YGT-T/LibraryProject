const path = require('path');
const express = require('express');
const sql = require('mssql/msnodesqlv8');

const app = express();
const PORT = 3000;

const DB_CONFIG = {
  connectionString:
    'Driver={ODBC Driver 18 for SQL Server};Server=.;Database=KutuphaneYonetim;Trusted_Connection=Yes;TrustServerCertificate=Yes;',
};

app.use(express.json());
app.use(express.static(__dirname));

let poolPromise = null;
function getPool() {
  if (!poolPromise) {
    poolPromise = sql.connect(DB_CONFIG).catch((err) => {
      poolPromise = null;
      throw err;
    });
  }
  return poolPromise;
}

function yazarParcala(tamAd) {
  const temiz = String(tamAd || '').trim().replace(/\s+/g, ' ');
  if (!temiz) return { ad: 'Bilinmeyen', soyad: 'Yazar' };
  const parcalar = temiz.split(' ');
  if (parcalar.length === 1) return { ad: parcalar[0], soyad: '-' };
  const soyad = parcalar.pop();
  return { ad: parcalar.join(' '), soyad };
}

async function yazarBulVeyaEkle(pool, tamAd) {
  const { ad, soyad } = yazarParcala(tamAd);
  const mevcut = await pool
    .request()
    .input('ad', sql.NVarChar(50), ad)
    .input('soyad', sql.NVarChar(50), soyad)
    .query('SELECT TOP 1 Yazar_no FROM YAZARLAR WHERE Yazar_adi = @ad AND Yazar_soyadi = @soyad');

  if (mevcut.recordset.length > 0) {
    return mevcut.recordset[0].Yazar_no;
  }

  const eklenen = await pool
    .request()
    .input('ad', sql.NVarChar(50), ad)
    .input('soyad', sql.NVarChar(50), soyad)
    .query('INSERT INTO YAZARLAR (Yazar_adi, Yazar_soyadi) OUTPUT INSERTED.Yazar_no VALUES (@ad, @soyad)');

  return eklenen.recordset[0].Yazar_no;
}

async function merkezSubeNoGetir(pool) {
  const mevcut = await pool.request().query('SELECT TOP 1 Kutuphane_no FROM KUTUPHANE ORDER BY Kutuphane_no ASC');
  if (mevcut.recordset.length > 0) {
    return mevcut.recordset[0].Kutuphane_no;
  }

  const adres = await pool
    .request()
    .query(
      "INSERT INTO ADRESLER (Cadde, Mahalle, Bina_no, Sehir, Posta_kodu, Ulke) OUTPUT INSERTED.Adres_no VALUES (N'Merkez', N'Merkez', '1', N'Tokat', 60100, N'Türkiye')"
    );
  const adresNo = adres.recordset[0].Adres_no;

  const sube = await pool
    .request()
    .input('adresNo', sql.Int, adresNo)
    .query(
      "INSERT INTO KUTUPHANE (Adres_no, Kutuphane_ismi, Aciklama) OUTPUT INSERTED.Kutuphane_no VALUES (@adresNo, N'Merkez', N'Merkez Kütüphane')"
    );
  return sube.recordset[0].Kutuphane_no;
}

// 1. Tüm kitapları listele (SELECT)
app.get('/api/kitaplar', async (req, res) => {
  try {
    const pool = await getPool();
    const sonuc = await pool.request().query(`
      SELECT
        K.ISBN AS isbn,
        K.Kitap_adi AS kitapAdi,
        ISNULL(STRING_AGG(Y.Yazar_adi + CASE WHEN Y.Yazar_soyadi = '-' THEN N'' ELSE N' ' + Y.Yazar_soyadi END, N', '), N'Belirtilmemiş') AS yazar,
        K.S_sayisi AS sayfa,
        ISNULL((SELECT SUM(KK.Miktar) FROM KITAP_KUTUPHANE KK WHERE KK.ISBN = K.ISBN), 0) AS stok
      FROM KITAPLAR K
      LEFT JOIN KITAP_YAZAR KY ON KY.ISBN = K.ISBN
      LEFT JOIN YAZARLAR Y ON Y.Yazar_no = KY.Yazar_no
      GROUP BY K.ISBN, K.Kitap_adi, K.S_sayisi
      ORDER BY K.Kitap_adi ASC
    `);
    res.json(sonuc.recordset);
  } catch (err) {
    console.error('GET /api/kitaplar hatası:', err);
    res.status(500).json({ error: 'SQL Server okuma hatası: ' + err.message });
  }
});

// 2. Yeni kitap ekle (INSERT)
app.post('/api/kitaplar', async (req, res) => {
  const { isbn, kitapAdi, yazar, sayfa, stok } = req.body;
  if (!isbn || !kitapAdi || !yazar || Number(sayfa) <= 0 || Number(stok) < 0) {
    return res.status(400).json({ error: 'Lütfen tüm alanları geçerli değerlerle doldurun.' });
  }

  try {
    const pool = await getPool();

    const varMi = await pool
      .request()
      .input('isbn', sql.VarChar(20), isbn.trim())
      .query('SELECT ISBN FROM KITAPLAR WHERE ISBN = @isbn');
    if (varMi.recordset.length > 0) {
      return res.status(409).json({ error: 'Bu ISBN numarası zaten kayıtlı.' });
    }

    await pool
      .request()
      .input('isbn', sql.VarChar(20), isbn.trim())
      .input('kitapAdi', sql.NVarChar(150), kitapAdi.trim())
      .input('sayfa', sql.Int, Number(sayfa))
      .query(`
        INSERT INTO KITAPLAR (ISBN, Kitap_adi, Yayin_tarihi, S_sayisi, Kitap_fiyati)
        VALUES (@isbn, @kitapAdi, GETDATE(), @sayfa, 120.00)
      `);

    const yazarNo = await yazarBulVeyaEkle(pool, yazar);
    await pool
      .request()
      .input('isbn', sql.VarChar(20), isbn.trim())
      .input('yazarNo', sql.Int, yazarNo)
      .query('INSERT INTO KITAP_YAZAR (ISBN, Yazar_no) VALUES (@isbn, @yazarNo)');

    const subeNo = await merkezSubeNoGetir(pool);
    await pool
      .request()
      .input('subeNo', sql.Int, subeNo)
      .input('isbn', sql.VarChar(20), isbn.trim())
      .input('stok', sql.Int, Number(stok))
      .query('INSERT INTO KITAP_KUTUPHANE (Kutuphane_no, ISBN, Miktar) VALUES (@subeNo, @isbn, @stok)');

    res.status(201).json({ ok: true });
  } catch (err) {
    console.error('POST /api/kitaplar hatası:', err);
    res.status(500).json({ error: 'SQL Server ekleme hatası: ' + err.message });
  }
});

// 3. Kitap güncelle (UPDATE)
app.put('/api/kitaplar/:isbn', async (req, res) => {
  const isbn = req.params.isbn;
  const { kitapAdi, yazar, sayfa, stok } = req.body;
  if (!kitapAdi || !yazar || Number(sayfa) <= 0 || Number(stok) < 0) {
    return res.status(400).json({ error: 'Lütfen geçerli değerler girin.' });
  }

  try {
    const pool = await getPool();
    const guncelle = await pool
      .request()
      .input('isbn', sql.VarChar(20), isbn)
      .input('kitapAdi', sql.NVarChar(150), kitapAdi.trim())
      .input('sayfa', sql.Int, Number(sayfa))
      .query('UPDATE KITAPLAR SET Kitap_adi = @kitapAdi, S_sayisi = @sayfa WHERE ISBN = @isbn');

    if (guncelle.rowsAffected[0] === 0) {
      return res.status(404).json({ error: 'Kitap bulunamadı.' });
    }

    const yazarNo = await yazarBulVeyaEkle(pool, yazar);
    await pool.request().input('isbn', sql.VarChar(20), isbn).query('DELETE FROM KITAP_YAZAR WHERE ISBN = @isbn');
    await pool
      .request()
      .input('isbn', sql.VarChar(20), isbn)
      .input('yazarNo', sql.Int, yazarNo)
      .query('INSERT INTO KITAP_YAZAR (ISBN, Yazar_no) VALUES (@isbn, @yazarNo)');

    const subeNo = await merkezSubeNoGetir(pool);
    await pool
      .request()
      .input('isbn', sql.VarChar(20), isbn)
      .input('subeNo', sql.Int, subeNo)
      .query('UPDATE KITAP_KUTUPHANE SET Miktar = 0 WHERE ISBN = @isbn AND Kutuphane_no <> @subeNo');

    const merkezVar = await pool
      .request()
      .input('isbn', sql.VarChar(20), isbn)
      .input('subeNo', sql.Int, subeNo)
      .query('SELECT Miktar FROM KITAP_KUTUPHANE WHERE ISBN = @isbn AND Kutuphane_no = @subeNo');

    if (merkezVar.recordset.length > 0) {
      await pool
        .request()
        .input('isbn', sql.VarChar(20), isbn)
        .input('subeNo', sql.Int, subeNo)
        .input('stok', sql.Int, Number(stok))
        .query('UPDATE KITAP_KUTUPHANE SET Miktar = @stok WHERE ISBN = @isbn AND Kutuphane_no = @subeNo');
    } else {
      await pool
        .request()
        .input('subeNo', sql.Int, subeNo)
        .input('isbn', sql.VarChar(20), isbn)
        .input('stok', sql.Int, Number(stok))
        .query('INSERT INTO KITAP_KUTUPHANE (Kutuphane_no, ISBN, Miktar) VALUES (@subeNo, @isbn, @stok)');
    }

    res.json({ ok: true });
  } catch (err) {
    console.error('PUT /api/kitaplar hatası:', err);
    res.status(500).json({ error: 'SQL Server güncelleme hatası: ' + err.message });
  }
});

// 4. Kitap sil (DELETE)
app.delete('/api/kitaplar/:isbn', async (req, res) => {
  const isbn = req.params.isbn;
  try {
    const pool = await getPool();
    await pool.request().input('isbn', sql.VarChar(20), isbn).query('DELETE FROM EMANET WHERE ISBN = @isbn');
    await pool.request().input('isbn', sql.VarChar(20), isbn).query('DELETE FROM KITAP_KUTUPHANE WHERE ISBN = @isbn');
    await pool.request().input('isbn', sql.VarChar(20), isbn).query('DELETE FROM KITAP_KATEGORI WHERE ISBN = @isbn');
    await pool.request().input('isbn', sql.VarChar(20), isbn).query('DELETE FROM KITAP_YAZAR WHERE ISBN = @isbn');

    const sil = await pool
      .request()
      .input('isbn', sql.VarChar(20), isbn)
      .query('DELETE FROM KITAPLAR WHERE ISBN = @isbn');

    if (sil.rowsAffected[0] === 0) {
      return res.status(404).json({ error: 'Kitap bulunamadı.' });
    }

    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/kitaplar hatası:', err);
    res.status(500).json({ error: 'SQL Server silme hatası: ' + err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Kütüphane API ve Web Sitesi çalışıyor: http://localhost:${PORT}`);
});
