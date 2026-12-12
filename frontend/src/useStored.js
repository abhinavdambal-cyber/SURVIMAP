import { useEffect, useState } from 'react'
export default function useStored(key, initial) {
  const read = () => { try { return JSON.parse(localStorage.getItem(key)) ?? initial } catch { return initial } }
  const [value, setValue] = useState(read)
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage unavailable */ } }, [key, value])
  useEffect(() => {
    const sync = e => e.key === key && setValue(read())
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])
  return [value, setValue]
}
