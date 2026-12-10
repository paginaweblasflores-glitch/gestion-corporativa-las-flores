import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // doc/ y database/ son material de referencia: no forman parte del build
  outputFileTracingExcludes: { '*': ['./doc/**', './database/**'] },
  devIndicators: { position: 'bottom-right' },
  experimental: {
    serverActions: { bodySizeLimit: '10mb' }, // evidencias (fotos y documentos)
  },
}

export default nextConfig
