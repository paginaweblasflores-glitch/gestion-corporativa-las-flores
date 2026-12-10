import type { MetadataRoute } from 'next'

/** Permite instalar el sistema como aplicación (celular, laptop): ícono propio y ventana sin barra del navegador. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Gestión Corporativa · Las Flores',
    short_name: 'Las Flores',
    description: 'Sistema de gestión corporativa — Restaurante Las Flores, Hotel Umaru y Restobar Mamina',
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    lang: 'es-PE',
    background_color: '#151419',
    theme_color: '#151419',
    icons: [
      { src: '/app/icono-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/app/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/app/icono-mascara-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
