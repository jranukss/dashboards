// T22.01 spike: what an Orca module outside the chat becomes when the cut stubs it. A call and a property answer
// another inert value, so code that only passes the value along keeps running. It iterates as empty and never looks like a promise.
// What React and Promise machinery probe for: an inert value has none of it, so it is never taken for a component or a thenable.
const ABSENT = new Set(['then', 'prototype', '$$typeof', 'toJSON', 'contextTypes', 'childContextTypes', 'getDerivedStateFromProps', 'getSnapshotBeforeUpdate', 'defaultProps', 'propTypes', 'displayName', 'render', 'isReactComponent'])
const cache = new WeakMap<object, Map<PropertyKey, unknown>>()

const CALL = Symbol('call')

// The same value every time, so a hook that returns an inert value keeps a stable identity across renders.
function child(self: object, key: PropertyKey, label: string): unknown {
  let children = cache.get(self)
  if (!children) cache.set(self, (children = new Map()))
  if (!children.has(key)) children.set(key, make(label))
  return children.get(key)
}

function make(label: string): unknown {
  const target = (() => {}) as unknown as object
  const proxy: unknown = new Proxy(target, {
    get(self, prop) {
      if (prop === Symbol.toPrimitive) return () => ''
      if (prop === Symbol.iterator) return function* () {}
      if (typeof prop === 'string' && ABSENT.has(prop)) return undefined
      if (prop === 'length') return 0
      if (prop === 'toString') return () => ''
      return child(self, prop, `${label}.${String(prop)}`)
    },
    apply: (self) => child(self, CALL, `${label}()`)
  })
  return proxy
}

export function inert(label: string): unknown {
  return make(label)
}
export const inertHook = inert
export const inertComponent = (): null => null
