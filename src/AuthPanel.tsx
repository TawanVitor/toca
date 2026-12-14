import { useState, type FormEvent } from 'react'
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
} from 'firebase/auth'
import { auth } from './firebase-client'

export default function AuthPanel() {
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!auth) {
      setErrorMessage('O Firebase ainda não está configurado.')
      return
    }

    setBusy(true)
    setErrorMessage('')
    try {
      if (mode === 'sign-up') {
        await createUserWithEmailAndPassword(auth, email.trim(), password)
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password)
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível autenticar. Tente novamente.',
      )
    } finally {
      setBusy(false)
    }
  }

  function changeMode() {
    setMode((current) => current === 'sign-in' ? 'sign-up' : 'sign-in')
    setErrorMessage('')
  }

  return (
    <section className="form-panel" aria-labelledby="auth-title">
      <p className="eyebrow">LISTA COMPARTILHADA DA CASA</p>
      <h2 id="auth-title">
        {mode === 'sign-in' ? 'Entre na sua Toca' : 'Crie sua conta'}
      </h2>
      <p className="form-description">
        {mode === 'sign-in'
          ? 'Entre para ver a lista de compras da sua casa.'
          : 'Depois de criar a conta, você poderá criar ou entrar em uma casa.'}
      </p>

      <form className="auth-form" onSubmit={submit}>
        <label>
          E-mail
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        <label>
          Senha
          <input
            type="password"
            autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={6}
            required
          />
        </label>
        {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}
        <button className="primary-button" type="submit" disabled={busy}>
          {busy
            ? 'Aguarde...'
            : mode === 'sign-in'
              ? 'Entrar'
              : 'Criar conta'}
        </button>
      </form>

      <p className="form-switch">
        {mode === 'sign-in' ? 'Ainda não tem uma conta?' : 'Já tem uma conta?'}
        {' '}
        <button type="button" onClick={changeMode}>
          {mode === 'sign-in' ? 'Criar conta' : 'Entrar'}
        </button>
      </p>
    </section>
  )
}
