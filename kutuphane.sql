CREATE DATABASE KutuphaneYonetim;
GO

USE KutuphaneYonetim;

CREATE TABLE ADRESLER (
    Adres_no    INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    Cadde       NVARCHAR(100) NULL,
    Mahalle     NVARCHAR(100) NOT NULL,
    Bina_no     VARCHAR(15) NOT NULL,
    Sehir       NVARCHAR(50) NOT NULL,
    Posta_kodu  INT NOT NULL,
    Ulke        NVARCHAR(50) NOT NULL CONSTRAINT df_adres_ulke DEFAULT N'Türkiye',
    CONSTRAINT chk_adres_postakodu CHECK (Posta_kodu >= 1000 AND Posta_kodu <= 99999)
);

CREATE TABLE KUTUPHANE (
    Kutuphane_no    INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    Adres_no        INT NOT NULL UNIQUE,
    Kutuphane_ismi  NVARCHAR(100) NOT NULL,
    Aciklama        NVARCHAR(250) NULL,
    CONSTRAINT fk_kutuphane_adres FOREIGN KEY (Adres_no) REFERENCES ADRESLER (Adres_no)
);

CREATE TABLE UYELER (
    Uye_no      INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    Uye_adi     NVARCHAR(50) NOT NULL,
    Uye_soyadi  NVARCHAR(50) NOT NULL,
    Cinsiyet    BIT NOT NULL,
    Adres_no    INT NOT NULL,
    Telefon     VARCHAR(15) NOT NULL,
    E_posta     VARCHAR(100) NOT NULL,
    CONSTRAINT uq_uye_eposta UNIQUE (E_posta),
    CONSTRAINT chk_uye_eposta CHECK (E_posta LIKE '%@%.%'),
    CONSTRAINT fk_uye_adres FOREIGN KEY (Adres_no) REFERENCES ADRESLER (Adres_no)
);

CREATE TABLE KITAPLAR (
    ISBN          VARCHAR(20) NOT NULL PRIMARY KEY,
    Kitap_adi     NVARCHAR(150) NOT NULL,
    Yayin_tarihi  DATETIME NOT NULL,
    S_sayisi      INT NOT NULL,
    Kitap_fiyati  DECIMAL(8,2) NOT NULL CONSTRAINT df_kitap_fiyat DEFAULT 120.00,
    CONSTRAINT chk_kitap_sayfa CHECK (S_sayisi > 0),
    CONSTRAINT chk_kitap_fiyat CHECK (Kitap_fiyati >= 0)
);

CREATE TABLE YAZARLAR (
    Yazar_no      INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    Yazar_adi     NVARCHAR(50) NOT NULL,
    Yazar_soyadi  NVARCHAR(50) NOT NULL
);

CREATE TABLE KATEGORILER (
    Kategori_no   INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    Kategori_adi  NVARCHAR(60) NOT NULL UNIQUE
);

CREATE TABLE KITAP_KUTUPHANE (
    Kutuphane_no  INT NOT NULL,
    ISBN          VARCHAR(20) NOT NULL,
    Miktar        INT NOT NULL CONSTRAINT df_kk_miktar DEFAULT 1,
    CONSTRAINT pk_kitap_kutuphane PRIMARY KEY (Kutuphane_no, ISBN),
    CONSTRAINT fk_kk_kutuphane FOREIGN KEY (Kutuphane_no) REFERENCES KUTUPHANE (Kutuphane_no),
    CONSTRAINT fk_kk_kitap FOREIGN KEY (ISBN) REFERENCES KITAPLAR (ISBN),
    CONSTRAINT chk_kk_miktar CHECK (Miktar >= 0)
);

CREATE TABLE KITAP_KATEGORI (
    ISBN         VARCHAR(20) NOT NULL,
    Kategori_no  INT NOT NULL,
    CONSTRAINT pk_kitap_kategori PRIMARY KEY (ISBN, Kategori_no),
    CONSTRAINT fk_kkt_kitap FOREIGN KEY (ISBN) REFERENCES KITAPLAR (ISBN),
    CONSTRAINT fk_kkt_kategori FOREIGN KEY (Kategori_no) REFERENCES KATEGORILER (Kategori_no)
);

CREATE TABLE KITAP_YAZAR (
    ISBN      VARCHAR(20) NOT NULL,
    Yazar_no  INT NOT NULL,
    CONSTRAINT pk_kitap_yazar PRIMARY KEY (ISBN, Yazar_no),
    CONSTRAINT fk_ky_kitap FOREIGN KEY (ISBN) REFERENCES KITAPLAR (ISBN),
    CONSTRAINT fk_ky_yazar FOREIGN KEY (Yazar_no) REFERENCES YAZARLAR (Yazar_no)
);

CREATE TABLE EMANET (
    Emanet_no       INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    ISBN            VARCHAR(20) NOT NULL,
    Uye_no          INT NOT NULL,
    Kutuphane_no    INT NOT NULL,
    Emanet_tarihi   DATETIME NOT NULL CONSTRAINT df_emanet_tarih DEFAULT GETDATE(),
    Teslim_tarihi   DATETIME NULL,
    Gecikme_cezasi  DECIMAL(10,2) NOT NULL CONSTRAINT df_emanet_ceza DEFAULT 0.00,
    CONSTRAINT fk_emanet_kitap FOREIGN KEY (ISBN) REFERENCES KITAPLAR (ISBN),
    CONSTRAINT fk_emanet_uye FOREIGN KEY (Uye_no) REFERENCES UYELER (Uye_no),
    CONSTRAINT fk_emanet_kutuphane FOREIGN KEY (Kutuphane_no) REFERENCES KUTUPHANE (Kutuphane_no),
    CONSTRAINT chk_emanet_tarih CHECK (Teslim_tarihi IS NULL OR Teslim_tarihi >= Emanet_tarihi),
    CONSTRAINT chk_emanet_ceza CHECK (Gecikme_cezasi >= 0)
);
