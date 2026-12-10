import type { Metadata, Viewport } from 'next'
import { Inter, Poppins } from 'next/font/google'
import './globals.css'
import { RegistrarApp } from '@/components/instalar-app'
import { SCRIPT_CAPTURA } from '@/lib/app-instalable'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' })
const poppins = Poppins({ subsets: ['latin'], weight: ['600', '700'], variable: '--font-poppins', display: 'swap' })

export const metadata: Metadata = {
  title: { default: 'Gestión Corporativa · Las Flores', template: '%s · Gestión Las Flores' },
  description: 'Sistema de gestión corporativa — Restaurante Las Flores, Hotel Umaru y Restobar Mamina',
  icons: { icon: '/logos/flores-icon.png', apple: '/app/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'Las Flores', statusBarStyle: 'black-translucent' },
}

export const viewport: Viewport = { themeColor: '#151419' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // suppressHydrationWarning: extensiones del navegador agregan atributos a <html> (solo afecta a esta etiqueta)
  return (
    <html lang="es-PE" className={`${inter.variable} ${poppins.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: SCRIPT_CAPTURA }} /></head>
      <body className="min-h-dvh font-sans">{children}<RegistrarApp /></body>
    </html>
  )
}
