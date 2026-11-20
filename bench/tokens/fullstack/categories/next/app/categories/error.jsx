'use client'

export default function Error({ error, reset }) {
  return (
    <p>
      {error.message} <button onClick={reset}>Retry</button>
    </p>
  )
}
