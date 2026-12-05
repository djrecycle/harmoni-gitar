# Tema "Kayu & Senar" untuk Harmoni Gitar

Acuan desain: https://claude.ai/artifact/2TfSMEQfrbvcdPKT4adjBx

## 1. Ganti dua file

- `src/app/globals.css` — warna terang dan gelap yang baru, font judul, warna kursor alphaTab, dan kelas rosette.
- `src/app/layout.tsx` — menambah font Bricolage Grotesque (`--font-bricolage`) dan warna `themeColor` browser.

Nama variabel lama (`primary`, `accent`, `muted`, `success`, dst.) tetap sama, jadi semua komponen langsung ikut berubah warna tanpa diedit.

## 2. Kelas Tailwind baru

| Kelas | Untuk |
| --- | --- |
| `bg-rosewood text-rosewood-foreground` | Kartu hero gelap: "Latihan hari ini", kartu level |
| `text-rosewood-muted`, `bg-rosewood-soft` | Teks sekunder dan kotak kecil di dalam kartu rosewood |
| `bg-xp text-white`, `bg-xp-soft` | Level, XP, kuis |
| `font-display` | Judul besar (h1–h3 otomatis sudah memakainya) |

## 3. Lingkaran progres rosette

```tsx
// progress = menit selesai / total menit (0–1)
const C = 2 * Math.PI * 56;
<svg viewBox="0 0 128 128" className="size-32" role="img" aria-label={`Latihan hari ini: ${done} dari ${total} menit`}>
  <circle cx="64" cy="64" r="56" strokeWidth="10" className="rosette-track" />
  <circle cx="64" cy="64" r="56" strokeWidth="10" className="rosette-arc"
          strokeDasharray={`${C * progress} ${C}`} transform="rotate(-90 64 64)" />
  <circle cx="64" cy="64" r="44" strokeWidth="6" className="rosette-tiles" />
  <circle cx="64" cy="64" r="44" strokeWidth="6" className="rosette-tiles-alt" />
  <circle cx="64" cy="64" r="36" className="rosette-hole" />
</svg>
```

## 4. Contoh perintah untuk Claude Code

> Baca PANDUAN-TEMA.md. Terapkan desain dari kanvas Harmoni Gitar ke halaman siswa, mulai dari `src/app/siswa/page.tsx`:
> kartu "Latihan hari ini" berwarna rosewood dengan rosette, chip streak di header, kartu level, "Lanjutkan belajar"
> dengan bar 12 pelajaran, tantangan minggu ini, dan catatan guru. Lalu navigasi bawah di HP dengan tombol Latihan
> bulat di tengah. Jangan ubah logika data.

Fitur level, XP, lencana, dan tantangan mingguan belum ada di database. Kerjakan tampilan dulu, logikanya menyusul.

## Catatan

- Warna mode gelap adalah usulan (belum digambar di kanvas): latar cokelat sangat gelap, oranye lebih terang.
- Semua pasangan teks utama sudah dicek kontrasnya (minimal 4.5:1).
