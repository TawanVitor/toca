import { useState } from 'react'
import CreateHousePanel from './CreateHousePanel'

type Props = {
  uid: string
  onCopyUid: () => void
  onCreate: (name: string) => Promise<void>
  errorMessage: string
  notice: string
  onBack?: () => void
}

type HubView = 'choices' | 'create' | 'join'

function HouseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
    </svg>
  )
}

function MemberIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3 20v-1a6 6 0 0 1 12 0v1M19 8v6m-3-3h6" />
    </svg>
  )
}

export default function HouseHubPanel({
  uid,
  onCopyUid,
  onCreate,
  errorMessage,
  notice,
  onBack,
}: Props) {
  const [view, setView] = useState<HubView>('choices')

  if (view === 'create') {
    return (
      <CreateHousePanel
        onCreate={onCreate}
        onCancel={() => setView('choices')}
      />
    )
  }

  if (view === 'join') {
    return (
      <section className="form-panel" aria-labelledby="join-house-title">
        <p className="eyebrow">JÁ TEM UMA TOCA?</p>
        <h2 id="join-house-title">Entre numa casa existente</h2>
        <p className="form-description">
          Peça ao responsável pela casa para adicionar você usando seu ID.
          Depois disso, ela aparecerá automaticamente na sua lista.
        </p>
        <div className="join-id">
          <code>{uid}</code>
          <button className="text-button" type="button" onClick={onCopyUid}>
            Copiar meu ID
          </button>
        </div>
        {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}
        {notice && <p className="status-message" role="status">{notice}</p>}
        <button
          className="text-button hub-back-button"
          type="button"
          onClick={() => setView('choices')}
        >
          Voltar às opções
        </button>
        {onBack && (
          <button className="text-button hub-back-button" type="button" onClick={onBack}>
            Voltar para minhas casas
          </button>
        )}
      </section>
    )
  }

  return (
    <section className="form-panel house-hub" aria-labelledby="house-hub-title">
      <p className="eyebrow">SUA TOCA COMEÇA AQUI</p>
      <h2 id="house-hub-title">O que você quer fazer?</h2>
      <p className="form-description">
        Monte sua casa ou entre para uma lista compartilhada.
      </p>
      <nav className="house-hub-options" aria-label="Opções de casa">
        <button
          className="house-hub-option"
          type="button"
          onClick={() => setView('create')}
        >
          <span className="house-hub-icon"><HouseIcon /></span>
          <span className="house-hub-copy">
            <strong>Montar a minha casa</strong>
            <small>Crie uma lista e convide os moradores.</small>
          </span>
          <span className="house-hub-chevron" aria-hidden="true">›</span>
        </button>
        <button
          className="house-hub-option"
          type="button"
          onClick={() => setView('join')}
        >
          <span className="house-hub-icon"><MemberIcon /></span>
          <span className="house-hub-copy">
            <strong>Entrar numa casa que já existe</strong>
            <small>Compartilhe seu ID com quem administra a casa.</small>
          </span>
          <span className="house-hub-chevron" aria-hidden="true">›</span>
        </button>
      </nav>
      {onBack && (
        <button className="text-button hub-back-button" type="button" onClick={onBack}>
          Voltar para minhas casas
        </button>
      )}
    </section>
  )
}
