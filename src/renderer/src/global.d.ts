import type { LifeOsApi } from '../../preload/index'
import type { JSX as ReactJSX } from 'react'

declare global {
  interface Window {
    api: LifeOsApi
  }
  namespace JSX {
    type Element = ReactJSX.Element
  }
}

export {}
