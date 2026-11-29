import '@/styles/globals.scss'
import { useEffect } from 'react'
import type { AppProps } from 'next/app'

import Layout from '@/components/Layout'

export default function App({ Component, pageProps }: AppProps) {
  // Card images are kept in the browser cache by public/sw.js.
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch((error) => {
        console.warn('Image cache is off: service worker not registered', error)
      })
    }
  }, [])

  return (
    <Layout>
      <Component {...pageProps} />
    </Layout>
  )
}
