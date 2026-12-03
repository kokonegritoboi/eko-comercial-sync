# EKO — Comercial Sincronizado (Pantalla TV + Teléfonos como Controles)

Proyecto Next.js (App Router) diseñado para proyectar un video en una pantalla TV (`/tv`) mientras los teléfonos del salón (`/control`) actúan como controles y receptores de audio sincronizado con latencia mínima.

## Cómo probarlo en 2 minutos
1. Instala dependencias: `npm install`
2. Copia `.env.example` a `.env.local` y pega tus credenciales de Supabase (`NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`). No requiere crear tablas: usa Supabase Realtime Broadcast y Presence.
3. Ejecuta en desarrollo: `npm run dev`
4. Sube tus archivos finales en `public/media/`:
   - `public/media/comercial-tv.mp4`
   - `public/media/comercial-audifonos.mp3`
