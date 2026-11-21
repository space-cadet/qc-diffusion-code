import { useEffect } from 'react'

interface MathJaxApi {
  startup?: { promise?: Promise<unknown> }
  typesetClear?: (elements?: Element[]) => void
  typesetPromise?: (elements?: Element[]) => Promise<void>
}

interface MathJaxConfig extends MathJaxApi {
  tex?: {
    inlineMath: string[][]
    displayMath: string[][]
    processEscapes: boolean
  }
  startup?: MathJaxApi['startup'] & { typeset?: boolean }
}

declare global {
  interface Window {
    MathJax?: MathJaxConfig
  }
}

const SCRIPT_ID = 'MathJax-script'
const SCRIPT_URL = 'https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-chtml.js'
const MATH_DELIMITER = /\\\(|\\\[|\$\$|\$[^$\n]+\$/
const TYPESETTABLE_BLOCK = 'p, li, dt, dd, blockquote, summary, h1, h2, h3, h4, h5, h6, td, th, button, label, div'

let mathJaxPromise: Promise<MathJaxConfig> | null = null

function loadMathJax(): Promise<MathJaxConfig> {
  if (mathJaxPromise) return mathJaxPromise

  if (window.MathJax?.typesetPromise) {
    mathJaxPromise = Promise.resolve(window.MathJax.startup?.promise).then(() => window.MathJax!)
    return mathJaxPromise
  }

  window.MathJax = {
    tex: {
      inlineMath: [['\\(', '\\)'], ['$', '$']],
      displayMath: [['\\[', '\\]'], ['$$', '$$']],
      processEscapes: true,
    },
    startup: { typeset: false },
  }

  mathJaxPromise = new Promise<MathJaxConfig>((resolve, reject) => {
    let script = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null
    if (!script) {
      script = document.createElement('script')
      script.id = SCRIPT_ID
      script.src = SCRIPT_URL
      script.async = true
    }

    script.addEventListener('load', () => {
      const mathJax = window.MathJax
      if (!mathJax?.typesetPromise) {
        reject(new Error('MathJax loaded without its typesetting API'))
        return
      }
      Promise.resolve(mathJax.startup?.promise).then(() => resolve(mathJax), reject)
    }, { once: true })
    script.addEventListener('error', () => reject(new Error('Could not load MathJax')), { once: true })
    if (!script.isConnected) document.head.append(script)
  })

  return mathJaxPromise
}

function hasMathMarkup(node: Node): boolean {
  return MATH_DELIMITER.test(node.textContent ?? '')
}

function isMathJaxOutput(element: Element): boolean {
  return element.matches('mjx-container, .MathJax') || Boolean(element.closest('mjx-container, .MathJax'))
}

function findTypesetTarget(node: Node, root: HTMLElement): Element | null {
  const element = node.nodeType === Node.ELEMENT_NODE
    ? node as Element
    : node.parentElement

  if (!element || !root.contains(element) || isMathJaxOutput(element)) return null

  const block = element.closest(TYPESETTABLE_BLOCK)
  return block && root.contains(block) ? block : element
}

function reduceNestedTargets(targets: Set<Element>): Element[] {
  return [...targets].filter(target => ![...targets].some(other => other !== target && other.contains(target)))
}

export function GlobalMathJax() {
  useEffect(() => {
    const root = document.getElementById('root')
    if (!root) return

    let disposed = false
    let mathJax: MathJaxConfig | null = null
    let scheduledFrame = 0
    let flushing = false
    const pendingTargets = new Set<Element>()

    const scheduleTypeset = () => {
      if (!mathJax || !pendingTargets.size || scheduledFrame) return
      scheduledFrame = window.requestAnimationFrame(() => {
        scheduledFrame = 0
        if (!mathJax || flushing || disposed) return

        const targets = reduceNestedTargets(pendingTargets)
        pendingTargets.clear()
        if (!targets.length) return

        flushing = true
        mathJax.typesetClear?.(targets)
        const typesetting = mathJax.typesetPromise?.(targets)
        if (!typesetting) {
          flushing = false
          return
        }
        typesetting
          .catch(error => console.error('MathJax could not typeset page content:', error))
          .finally(() => {
            flushing = false
            scheduleTypeset()
          })
      })
    }

    const queueMathFrom = (node: Node) => {
      const target = findTypesetTarget(node, root)
      if (target && hasMathMarkup(target)) {
        pendingTargets.add(target)
        scheduleTypeset()
      }
    }

    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'characterData') {
          queueMathFrom(record.target)
          continue
        }

        for (const removed of record.removedNodes) {
          if (removed.nodeType === Node.ELEMENT_NODE) {
            const element = removed as Element
            if (element.matches('mjx-container, .MathJax') || element.querySelector('mjx-container, .MathJax')) {
              mathJax?.typesetClear?.([element])
            }
          }
        }

        for (const added of record.addedNodes) queueMathFrom(added)
      }
    })
    observer.observe(root, { childList: true, characterData: true, subtree: true })

    void loadMathJax().then(loadedMathJax => {
      if (disposed) return
      mathJax = loadedMathJax
      pendingTargets.add(root)
      scheduleTypeset()
    }).catch(error => {
      if (!disposed) console.error('MathJax support is unavailable:', error)
    })

    return () => {
      disposed = true
      observer.disconnect()
      if (scheduledFrame) window.cancelAnimationFrame(scheduledFrame)
      mathJax?.typesetClear?.([root])
      pendingTargets.clear()
    }
  }, [])

  return null
}
