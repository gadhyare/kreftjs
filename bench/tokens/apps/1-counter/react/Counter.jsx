import { useState } from 'react'

export default function Counter() {
  const [count, setCount] = useState(0)
  const double = count * 2
  return (
    <>
      <button onClick={() => setCount(count + 1)}>Clicked {count} times</button>
      <p>Double: {double}</p>
    </>
  )
}
