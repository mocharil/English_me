# English Me 🇬🇧

Aplikasi belajar bahasa Inggris **personal** — bisa dipakai **offline** (materi lokal) dan **online** (materi + progres dari Supabase).

## Fitur

| Fitur | Keterangan |
|---|---|
| 📅 **Hari ini** | Rencana harian 2–3 langkah (review kata, lesson, listening/speaking) dengan satu tombol untuk langkah berikutnya. |
| ⏯️ **Lanjut dari posisi terakhir** | Lesson bisa ditutup kapan saja, lalu dilanjutkan di soal yang sama (disimpan di perangkat). |
| 🎧 **Latihan per skill** | Kartu kata, listening, speaking, dan perbaiki kesalahan, terpisah dari lesson. Kata yang terlewat digarisbawahi. |
| 🔎 **Kata saya** | Cari semua kata yang sudah dipelajari, lihat kekuatan ingatan dan jadwal review-nya. |
| ⌨️ **Shortcut keyboard** | `1`–`5` pilih jawaban, `Enter` cek/lanjut, `Spasi` buka kartu, `Ctrl+Spasi` ulang audio saat mengetik. |
| 🎯 **Tes level adaptif** | Mulai dari A2, naik/turun sesuai jawaban (grammar, vocab, reading, listening). Hasil: level CEFR + skill terlemah. |
| 🧭 **Rekomendasi personal** | Lesson diprioritaskan sesuai level & tujuanmu (kerja, meeting, email, ngobrol, traveling, TOEIC/IELTS). |
| 📚 **30 lesson A1–C1** | Kartu kosakata bergambar (flip + audio), dialog, latihan. |
| 🎨 **Grammar visual** | "Intinya" 1 kalimat, rumus berwarna (subjek/kata kerja/objek…), garis waktu tenses, tabel, ❌ vs ✅, skala, "cara gampang ingat". |
| 🔍 **Pre-test & 🏁 Post-test** | Tiap lesson diawali pre-test dan ditutup post-test (soal sama) → grafik "sebelum vs sesudah". |
| ✍️ **6 jenis latihan** | Pilihan ganda, isian, susun kalimat, dikte (listening), bicara (speech recognition), terjemahan. |
| 🧠 **Spaced repetition** | Kata dari tiap lesson otomatis masuk kartu review (sistem SM-2). |
| 📝 **Catatan kesalahan** | Soal yang salah dikumpulkan & bisa dilatih ulang. |
| 🔥 **Motivasi** | XP, streak harian, target harian, suara efek. |
| 📶 **Offline-first** | Semua materi ada di dalam app. Setelah dibuka sekali (versi build), app jalan tanpa internet. |
| ☁️ **Online via Supabase** | Login → progres tersinkron antar perangkat, materi tambahan dari tabel `lessons` otomatis muncul (dan di-cache untuk offline). |
| 🔒 **Progres tidak hilang** | Setiap perubahan disimpan ke Supabase ±1,5 detik kemudian (dan saat tab ditutup). Saat offline, perubahan diantre lalu dikirim otomatis. Riwayat pre/post-test, lesson & tes level juga disimpan permanen di tabel `activity` (tidak bisa ditimpa). |

### Online vs offline — cara kerjanya
1. Saat dibuka, app mengecek internet **dan** apakah Supabase bisa dihubungi.
2. **Tersambung** → ambil lesson dari tabel `lessons` (menimpa versi lokal dengan id sama + menambah yang baru), lalu sinkron progres (digabung, tidak saling menimpa).
3. **Tidak tersambung** → pakai materi lokal (`src/content/*.ts`) + cache materi online terakhir. Progres tetap tersimpan di perangkat dan disinkron otomatis saat online lagi.

Status penyimpanan terlihat di bagian bawah menu kiri (di HP: titik warna di kanan atas).

## Menjalankan

Butuh Node.js 20+.

```bash
npm install
npm run dev        # mode development → http://127.0.0.1:4173
```

Untuk pemakaian harian (dengan dukungan offline/service worker):

```bash
npm run build
npm run preview    # → http://127.0.0.1:4173
```

Dev dan preview sengaja memakai alamat yang sama (**http://127.0.0.1:4173**) karena progres lokal browser tersimpan per alamat.

Buka di **Chrome/Edge** (speech recognition untuk latihan bicara hanya ada di sana). Bisa di-*install* sebagai app: menu browser → "Install English Me".

## Setup Supabase (sekali saja, ±5 menit)

1. Buka dashboard Supabase organisasimu → **New project** (catat password database).
2. **SQL Editor → New query** → copy isi `supabase/schema.sql` → **Run**.
3. Generate & jalankan materi online:
   ```bash
   npm run seed     # membuat supabase/seed.sql dari materi lokal
   ```
   Copy isi `supabase/seed.sql` ke SQL Editor → **Run**.
4. **Project Settings → API**: copy **Project URL** dan **anon / publishable key**.
5. Masukkan ke app: **Akun → Akun dan penyimpanan cloud → Konfigurasi Supabase** → Simpan.
   (Atau buat file `.env.local` dari `.env.example`.)
6. Di app, klik **Daftar baru** (email + password), lalu masuk lewat **Sudah punya akun**.
   - Kalau Supabase meminta konfirmasi email, klik link di email dulu. Untuk app personal kamu bisa mematikannya di **Authentication → Sign In / Providers → Email → Confirm email**.
   - Setelah akunmu jadi, sebaiknya matikan pendaftaran baru: **Authentication → Sign In / Providers → Allow new users to sign up → off**, supaya hanya kamu yang bisa masuk.

> ⚠️ Jangan pernah pakai `service_role` key di app — cukup anon/publishable key. Keamanan data dijaga oleh Row Level Security (tiap user hanya bisa baca/tulis progresnya sendiri).

### Menambah materi online
Tambah baris di tabel `lessons` (Table Editor): `id` unik (mis. `b1-07`), `level`, `ord`, dan `data` berisi JSON lesson sesuai tipe `Lesson` di `src/types.ts` (contoh: lihat salah satu baris hasil seed). Materi baru otomatis muncul saat app online, dan tersimpan untuk dipakai offline.

## Struktur

```
src/
  content/        materi offline (lessons-a1..c1.ts, placement.ts)
  lib/            store (progres), session (lanjut lesson), plan (rencana harian), practice (soal latihan),
                  sync (Supabase), srs, speech, keys (shortcut), placement, recommend
  components/     ExerciseView (mesin latihan), FeedbackBar, Visuals, Icon, UI kecil
  pages/          Onboarding, Home, Learn, LessonPlayer, Practice, PlacementTest, Progress, Settings
  styles.css      design system "Highlighter" (token warna di bagian atas)
supabase/         schema.sql (+ seed.sql hasil generate)
scripts/          gen-seed.mjs, check-content.mjs
public/sw.js      service worker untuk offline
```

`npm run check-content` memvalidasi struktur & kunci jawaban semua materi.
