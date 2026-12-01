// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  future: {
    compatibilityVersion: 4
  },
  devtools: { enabled: false },
  modules: [
    '@nuxt/ui',
    '@vueuse/nuxt'
  ],
  runtimeConfig: {
    public: {
      NUXT_PUBLIC_BASE_URL: process.env.NUXT_PUBLIC_BASE_URL || 'http://192.168.23.102:92/',
      NUXT_PUBLIC_API_NAME: process.env.NUXT_PUBLIC_API_NAME || 'api',
      NUXT_PUBLIC_SYSTEM: process.env.NUXT_PUBLIC_SYSTEM || 'leitner',
      NUXT_PUBLIC_INDEX_KEY: process.env.NUXT_PUBLIC_INDEX_KEY || 'qucard',
    }
  },
  css: [
    '~/assets/css/main.css'
  ],
  app: {
    head: {
      htmlAttrs: {
        dir: 'rtl',
        lang: 'fa'
      },
      title: 'جعبه لایتنر هوشمند | سامانه مرور و یادگیری فاصله‌دار',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1, maximum-scale=1' },
        { name: 'description', content: 'سامانه پیشرفته مرور فلش‌کارت با جعبه لایتنر و پشتیبانی کامل از فایل اکسل و زبان عربی و فارسی' }
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }
      ]
    }
  },
  colorMode: {
    preference: 'light'
  }
})
