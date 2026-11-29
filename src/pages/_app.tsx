import '@/styles/globals.scss'
import type { AppProps } from 'next/app'
import Head from 'next/head'

import Layout from '@/components/Layout'

export default function App({ Component, pageProps }: AppProps) {
  return (
    <Layout>
      {/* Here, not in a page, so every page gets it; Next.js warns against it in _document. */}
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <Component {...pageProps} />
    </Layout>
  )
}
