import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import type { PluginListenerHandle } from '@capacitor/core'
import {
  onAuthStateChanged,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth'
import './App.css'
import { ActivityBell } from './ActivityBell'
import AuthPanel from './AuthPanel'
import HouseHubPanel from './HouseHubPanel'
import ProfileNamePanel from './ProfileNamePanel'
import {
  checkAndroidUpdate,
  installAndroidUpdate,
  listenForAndroidUpdateFailure,
  listenForAndroidUpdateReady,
  type AndroidUpdate,
} from './android-app-update'
import {
  isAndroidApp,
  registerAndroidPush,
  unregisterAndroidPush,
} from './android-push'
import {
  addHouseItem,
  createHouseInvite,
  createHouse,
  deleteHouse,
  deleteHouseItem,
  joinHouseWithInvite,
  removeHouseMember,
  setHouseItemStatus,
  syncHouseMemberDisplayNames,
  watchHouseItems,
  watchHouseInvite,
  watchHouseMembers,
  watchHouseMemberships,
  type HouseholdMember,
  type HouseMembership,
  type ItemStatus,
  type ShoppingItem,
} from './firestore-data'
import { auth, db, isFirebaseConfigured } from './firebase-client'

type Filter = 'todos' | ItemStatus
type Theme = 'light' | 'dark'

const filters: { id: Filter; label: string }[] = [
  { id: 'todos', label: 'Tudo' },
  { id: 'acabou', label: 'Acabou' },
  { id: 'pouco', label: 'Pouco' },
  { id: 'tem', label: 'Em casa' },
]

const footerQuotes = [
  {
    text: 'Se mais pessoas valorizassem o lar acima do ouro, este mundo seria um lugar mais feliz.',
    author: 'Thorin Escudo de Carvalho',
  },
  {
    text: 'Um lar bem cuidado começa pelas pequenas coisas.',
    author: 'Equipe Toca',
  },
  {
    text: 'O lar se fortalece quando o cuidado é compartilhado.',
    author: 'Equipe Toca',
  },
  {
    text: 'A rotina fica mais leve quando cada pessoa ajuda um pouco.',
    author: 'Equipe Toca',
  },
]

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="m5 10 3.2 3.2L15.5 6" />
    </svg>
  )
}

function BagIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 8h14l-1 12H6L5 8Z" />
      <path d="M9 9V6a3 3 0 0 1 6 0v3" />
    </svg>
  )
}

function ThemeIcon({ theme }: { theme: Theme }) {
  return theme === 'dark' ? (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20.2 15.4A8.5 8.5 0 0 1 8.6 3.8 8.5 8.5 0 1 0 20.2 15.4Z" />
    </svg>
  )
}

type SelectOption = {
  value: string
  label: string
}

const itemCategories = ['Mercearia', 'Limpeza', 'Higiene']
const itemCategoryOptions = itemCategories.map((category) => ({
  value: category,
  label: category,
}))
const itemStatusOptions: SelectOption[] = [
  { value: 'tem', label: 'Tem' },
  { value: 'pouco', label: 'Pouco' },
  { value: 'acabou', label: 'Acabou' },
]

function RoundedSelect({
  id,
  label,
  value,
  options,
  onChange,
  rootClassName,
  triggerClassName,
  placement,
}: {
  id: string
  label: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  rootClassName: string
  triggerClassName: string
  placement: 'above' | 'below'
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  )

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  useEffect(() => {
    if (open) optionRefs.current[selectedIndex]?.focus()
  }, [open, selectedIndex])

  function chooseOption(optionValue: string) {
    onChange(optionValue)
    setOpen(false)
    triggerRef.current?.focus()
  }

  function handleOptionKeyDown(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let nextIndex: number | undefined
    if (event.key === 'ArrowDown') nextIndex = (index + 1) % options.length
    if (event.key === 'ArrowUp') {
      nextIndex = (index - 1 + options.length) % options.length
    }
    if (event.key === 'Home') nextIndex = 0
    if (event.key === 'End') nextIndex = options.length - 1
    if (nextIndex !== undefined) {
      event.preventDefault()
      optionRefs.current[nextIndex]?.focus()
    }
  }

  return (
    <div className={`rounded-select ${rootClassName}`} ref={rootRef}>
      <button
        ref={triggerRef}
        id={id}
        className={`rounded-select__trigger ${triggerClassName}`}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        disabled={options.length === 0}
        onClick={() => setOpen((isOpen) => !isOpen)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            setOpen(true)
          }
        }}
      >
        <span className="rounded-select__value">
          {options.find((option) => option.value === value)?.label ?? value}
        </span>
        <svg className="rounded-select__chevron" viewBox="0 0 12 12" aria-hidden="true">
          <path d="m3 4.5 3 3 3-3" />
        </svg>
      </button>
      {open && (
        <div
          id={`${id}-menu`}
          className={`rounded-select__menu rounded-select__menu--${placement}`}
          role="menu"
          aria-label={label}
        >
          {options.map((option, index) => (
            <button
              key={option.value}
              ref={(element) => {
                optionRefs.current[index] = element
              }}
              type="button"
              className="rounded-select__option"
              role="menuitemradio"
              aria-checked={option.value === value}
              onClick={() => chooseOption(option.value)}
              onKeyDown={(event) => handleOptionKeyDown(event, index)}
            >
              <span>{option.label}</span>
              {option.value === value && (
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="m3.5 8 3 3 6-6" />
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function getInitialTheme(): Theme {
  const savedTheme = localStorage.getItem('toca:theme')
  if (savedTheme === 'light' || savedTheme === 'dark') return savedTheme
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
}

function isItemStatus(value: string): value is ItemStatus {
  return value === 'tem' || value === 'pouco' || value === 'acabou'
}

function App() {
  const [theme, setTheme] = useState<Theme>(getInitialTheme)
  const [user, setUser] = useState<User | null>(null)
  const [displayName, setDisplayName] = useState('')
  const [authLoading, setAuthLoading] = useState(Boolean(auth))
  const [authError, setAuthError] = useState('')
  const [houses, setHouses] = useState<HouseMembership[]>([])
  const [selectedHouseId, setSelectedHouseId] = useState('')
  const selectedHouseIdRef = useRef('')
  const previousItemsRef = useRef<{
    houseId: string
    items: Map<string, ShoppingItem>
  } | null>(null)
  const itemLongPressTimerRef = useRef<number | null>(null)
  const itemLongPressOriginRef = useRef<{ x: number; y: number } | null>(null)
  const deleteDialogCancelRef = useRef<HTMLButtonElement>(null)
  const deleteDialogConfirmRef = useRef<HTMLButtonElement>(null)
  const [housesLoading, setHousesLoading] = useState(false)
  const [housesError, setHousesError] = useState('')
  const [items, setItems] = useState<ShoppingItem[]>([])
  const [itemsLoading, setItemsLoading] = useState(false)
  const [itemsError, setItemsError] = useState('')
  const [members, setMembers] = useState<HouseholdMember[]>([])
  const [membersLoading, setMembersLoading] = useState(false)
  const [membersError, setMembersError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [androidUpdate, setAndroidUpdate] = useState<AndroidUpdate | null>(null)
  const [updateError, setUpdateError] = useState('')
  const [updatingApp, setUpdatingApp] = useState(false)
  const [registeringPush, setRegisteringPush] = useState(false)
  const [pushEnabled, setPushEnabled] = useState(false)
  const [filter, setFilter] = useState<Filter>('todos')
  const [newItemName, setNewItemName] = useState('')
  const [newItemCategory, setNewItemCategory] = useState('Mercearia')
  const [houseInviteCode, setHouseInviteCode] = useState<string | null>(null)
  const [inviteLoading, setInviteLoading] = useState(false)
  const [inviteError, setInviteError] = useState('')
  const [showHouseHub, setShowHouseHub] = useState(false)
  const [footerQuoteIndex, setFooterQuoteIndex] = useState(0)
  const [itemPendingDelete, setItemPendingDelete] = useState<ShoppingItem | null>(null)
  const [housePendingDelete, setHousePendingDelete] = useState<HouseMembership | null>(null)
  const [deletingHouse, setDeletingHouse] = useState(false)
  const [deleteHouseError, setDeleteHouseError] = useState('')

  useEffect(() => () => {
    if (itemLongPressTimerRef.current !== null) {
      window.clearTimeout(itemLongPressTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (!itemPendingDelete) return

    const previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
    deleteDialogCancelRef.current?.focus()

    function handleDeleteDialogKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setItemPendingDelete(null)
        return
      }

      if (event.key === 'Tab') {
        const cancelButton = deleteDialogCancelRef.current
        const confirmButton = deleteDialogConfirmRef.current
        if (event.shiftKey && document.activeElement === cancelButton) {
          event.preventDefault()
          confirmButton?.focus()
        } else if (!event.shiftKey && document.activeElement === confirmButton) {
          event.preventDefault()
          cancelButton?.focus()
        }
      }
    }

    document.addEventListener('keydown', handleDeleteDialogKeyDown)
    return () => {
      document.removeEventListener('keydown', handleDeleteDialogKeyDown)
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [itemPendingDelete])

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('toca:theme', theme)
  }, [theme])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setFooterQuoteIndex((index) => (index + 1) % footerQuotes.length)
    }, 10_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!isAndroidApp()) return

    let active = true
    void checkAndroidUpdate().then(
      (update) => {
        if (active) setAndroidUpdate(update)
      },
      (error: unknown) => {
        if (active) setUpdateError(errorText(error))
      },
    )
    let updateFailureListener: PluginListenerHandle | undefined
    let updateReadyListener: PluginListenerHandle | undefined
    void listenForAndroidUpdateFailure((message) => {
      if (active) {
        setUpdatingApp(false)
        setUpdateError(message)
      }
    }).then((listener) => {
      if (active) updateFailureListener = listener
      else void listener.remove()
    })
    void listenForAndroidUpdateReady(() => {
      if (active) setUpdatingApp(false)
    }).then((listener) => {
      if (active) updateReadyListener = listener
      else void listener.remove()
    })

    return () => {
      active = false
      void updateFailureListener?.remove()
      void updateReadyListener?.remove()
    }
  }, [])

  useEffect(() => {
    if (!auth) return

    return onAuthStateChanged(
      auth,
      (authenticatedUser) => {
        setUser(authenticatedUser)
        setDisplayName(authenticatedUser?.displayName?.trim() ?? '')
        setPushEnabled(false)
        setAuthError('')
        setShowHouseHub(false)
        setHouses([])
        setHousesError('')
        setHousesLoading(Boolean(authenticatedUser))
        selectedHouseIdRef.current = ''
        previousItemsRef.current = null
        setSelectedHouseId('')
        setItems([])
        setItemsLoading(false)
        setItemsError('')
        setMembers([])
        setMembersLoading(false)
        setMembersError('')
        setHouseInviteCode(null)
        setInviteError('')
        setAuthLoading(false)
      },
      (error) => {
        setAuthError(error.message)
        setAuthLoading(false)
      },
    )
  }, [])

  useEffect(() => {
    if (!user || !displayName || !db) return

    let active = true
    void syncHouseMemberDisplayNames(user.uid, displayName).catch((error: unknown) => {
      if (active) setActionError(errorText(error))
    })
    return () => {
      active = false
    }
  }, [user, displayName])

  useEffect(() => {
    if (!user || !isAndroidApp()) return

    let active = true
    void registerAndroidPush(user.uid, false).then(
      (enabled) => {
        if (active) setPushEnabled(enabled)
      },
      (error: unknown) => {
        if (active) setActionError(errorText(error))
      },
    )
    return () => {
      active = false
    }
  }, [user])

  useEffect(() => {
    if (!user || !displayName || !db) return
    return watchHouseMemberships(
      user,
      (nextHouses) => {
        setHouses(nextHouses)
        setHousesError('')
        if (nextHouses.length > 0) setShowHouseHub(false)
        const nextSelectedHouseId = nextHouses.some(
          (house) => house.id === selectedHouseIdRef.current,
        )
          ? selectedHouseIdRef.current
          : nextHouses[0]?.id ?? ''
        if (nextSelectedHouseId !== selectedHouseIdRef.current) {
          selectedHouseIdRef.current = nextSelectedHouseId
          previousItemsRef.current = null
          setSelectedHouseId(nextSelectedHouseId)
          setItems([])
          setMembers([])
          setHouseInviteCode(null)
          setInviteError('')
          setItemsLoading(Boolean(nextSelectedHouseId))
          setMembersLoading(Boolean(nextSelectedHouseId))
          setItemsError('')
          setMembersError('')
        }
        setHousesLoading(false)
      },
      (error) => {
        setHousesError(error.message)
        setHousesLoading(false)
      },
    )
  }, [user, displayName])

  useEffect(() => {
    if (!user || !selectedHouseId || !db) return
    return watchHouseItems(
      selectedHouseId,
      (nextItems) => {
        const previousItems = previousItemsRef.current
        if (previousItems?.houseId === selectedHouseId) {
          const changedItems = nextItems.filter((item) => {
            const previousItem = previousItems.items.get(item.id)
            return previousItem
              && previousItem.status !== item.status
              && item.updatedBy !== user.uid
              && item.status !== 'tem'
          })
          if (changedItems.length > 0) {
            const descriptions = changedItems.map((item) =>
              `${item.name} ${item.status === 'acabou' ? 'acabou' : 'está acabando'}`,
            )
            setNotice(`${descriptions.join('; ')} — atualizado por outro morador.`)
          }
        }
        previousItemsRef.current = {
          houseId: selectedHouseId,
          items: new Map(nextItems.map((item) => [item.id, item])),
        }
        setItems(nextItems)
        setItemsLoading(false)
      },
      (error) => {
        setItemsError(error.message)
        setItemsLoading(false)
      },
    )
  }, [selectedHouseId, user])

  useEffect(() => {
    if (!user || !selectedHouseId || !db) return
    return watchHouseMembers(
      selectedHouseId,
      (nextMembers) => {
        setMembers(nextMembers)
        setMembersLoading(false)
      },
      (error) => {
        setMembersError(error.message)
        setMembersLoading(false)
      },
    )
  }, [selectedHouseId, user])

  const selectedHouse = houses.find((house) => house.id === selectedHouseId)

  useEffect(() => {
    if (!selectedHouseId || selectedHouse?.role !== 'owner' || !db) {
      return
    }
    return watchHouseInvite(
      selectedHouseId,
      (invite) => {
        setHouseInviteCode(invite?.code ?? null)
        setInviteError('')
      },
      (error) => setInviteError(error.message),
    )
  }, [selectedHouseId, selectedHouse?.role])

  const needsShopping = items.filter((item) => item.status !== 'tem')
  const visibleItems = useMemo(
    () => items.filter((item) => filter === 'todos' || item.status === filter),
    [filter, items],
  )
  const groupedItems = visibleItems.reduce<Record<string, ShoppingItem[]>>(
    (groups, item) => {
      const categoryItems = groups[item.category]
      if (categoryItems) {
        categoryItems.push(item)
      } else {
        groups[item.category] = [item]
      }
      return groups
    },
    {},
  )

  async function handleSignOut() {
    if (!auth) return
    setAuthError('')
    try {
      if (user && isAndroidApp()) {
        await unregisterAndroidPush(user.uid)
      }
      await signOut(auth)
    } catch (error) {
      setAuthError(errorText(error))
    }
  }

  async function handleEnablePush() {
    if (!user) return
    setRegisteringPush(true)
    setActionError('')
    try {
      const enabled = await registerAndroidPush(user.uid, true)
      setPushEnabled(enabled)
      setNotice('Notificações ativadas neste aparelho.')
    } catch (error) {
      setActionError(errorText(error))
    } finally {
      setRegisteringPush(false)
    }
  }

  async function handleInstallAndroidUpdate() {
    if (!androidUpdate) return
    setUpdatingApp(true)
    setUpdateError('')
    try {
      const result = await installAndroidUpdate(androidUpdate.downloadUrl)
      if (result.permissionRequired) {
        setNotice(
          'Permita a instalação de apps para o Toca nas configurações e toque em Atualizar novamente.',
        )
        setUpdatingApp(false)
      } else {
        setNotice('Download iniciado. O instalador do Android abrirá ao terminar.')
      }
    } catch (error) {
      setUpdateError(errorText(error))
      setUpdatingApp(false)
    }
  }

  async function handleCreateHouse(name: string) {
    if (!user) throw new Error('Entre na sua conta antes de criar uma casa.')
    await createHouse(name, user, displayName)
    setShowHouseHub(false)
  }

  async function handleSaveDisplayName(name: string) {
    if (!user) throw new Error('Entre na sua conta antes de salvar seu nome.')
    await updateProfile(user, { displayName: name })
    setDisplayName(name)
  }

  async function handleJoinHouse(code: string) {
    if (!user) throw new Error('Entre na sua conta antes de entrar em uma casa.')
    const houseId = await joinHouseWithInvite(code, user, displayName)
    selectedHouseIdRef.current = houseId
    setSelectedHouseId(houseId)
    setItems([])
    setMembers([])
    setHouseInviteCode(null)
    setInviteError('')
    setItemsLoading(true)
    setMembersLoading(true)
    setItemsError('')
    setMembersError('')
    setShowHouseHub(false)
    setNotice('Você entrou na casa.')
  }

  async function handleCreateHouseInvite() {
    if (!user || !selectedHouseId) return
    setInviteLoading(true)
    setInviteError('')
    try {
      const code = await createHouseInvite(selectedHouseId, user.uid)
      setHouseInviteCode(code)
      setNotice('Código criado. Compartilhe-o somente com quem deve entrar.')
    } catch (error) {
      setInviteError(errorText(error))
    } finally {
      setInviteLoading(false)
    }
  }

  async function handleAddItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = newItemName.trim()
    if (!name || !user || !selectedHouseId) return

    setActionError('')
    setNotice('')
    try {
      await addHouseItem(
        selectedHouseId,
        name,
        newItemCategory,
        user.uid,
      )
      setNewItemName('')
    } catch (error) {
      setActionError(errorText(error))
    }
  }

  async function updateStatus(itemId: string, status: ItemStatus) {
    if (!user || !selectedHouseId) return

    setActionError('')
    setNotice('')
    try {
      await setHouseItemStatus(
        selectedHouseId,
        itemId,
        status,
        user.uid,
        displayName || user.email || 'Morador',
      )
    } catch (error) {
      setActionError(errorText(error))
    }
  }

  async function handleDeleteItem(item: ShoppingItem) {
    if (!selectedHouseId) return

    setActionError('')
    setNotice('')
    try {
      await deleteHouseItem(selectedHouseId, item.id)
      setNotice(`"${item.name}" foi removido.`)
    } catch (error) {
      setActionError(errorText(error))
    }
  }

  async function confirmItemDeletion() {
    if (!itemPendingDelete) return
    const item = itemPendingDelete
    setItemPendingDelete(null)
    await handleDeleteItem(item)
  }

  function cancelItemLongPress() {
    if (itemLongPressTimerRef.current !== null) {
      window.clearTimeout(itemLongPressTimerRef.current)
      itemLongPressTimerRef.current = null
    }
    itemLongPressOriginRef.current = null
  }

  function startItemLongPress(
    item: ShoppingItem,
    event: ReactPointerEvent<HTMLLIElement>,
  ) {
    cancelItemLongPress()
    if (
      !event.isPrimary
      || event.button !== 0
      || !user
      || (selectedHouse?.role !== 'owner' && item.createdBy !== user.uid)
      || (event.target instanceof Element
        && event.target.closest('button, a, input, select, [role="button"]'))
    ) {
      return
    }

    itemLongPressOriginRef.current = { x: event.clientX, y: event.clientY }
    itemLongPressTimerRef.current = window.setTimeout(() => {
      itemLongPressTimerRef.current = null
      itemLongPressOriginRef.current = null
      setItemPendingDelete(item)
    }, 650)
  }

  function moveItemLongPress(event: ReactPointerEvent<HTMLLIElement>) {
    const origin = itemLongPressOriginRef.current
    if (!origin) return
    if (Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 10) {
      cancelItemLongPress()
    }
  }

  async function handleRemoveMember(memberUid: string) {
    if (
      !selectedHouseId
      || !window.confirm('Remover este morador da casa?')
    ) {
      return
    }

    setActionError('')
    setNotice('')
    try {
      await removeHouseMember(selectedHouseId, memberUid)
      setNotice('Morador removido da casa.')
    } catch (error) {
      setActionError(errorText(error))
    }
  }

  async function confirmHouseDeletion() {
    if (!user || !housePendingDelete) return

    setDeletingHouse(true)
    setDeleteHouseError('')
    setActionError('')
    setNotice('')
    try {
      await deleteHouse(housePendingDelete.id, user.uid)
      setHousePendingDelete(null)
      setNotice('Casa apagada.')
    } catch (error) {
      setDeleteHouseError(errorText(error))
    } finally {
      setDeletingHouse(false)
    }
  }

  async function copyHouseInvite() {
    if (!houseInviteCode) return
    setInviteError('')
    try {
      await navigator.clipboard.writeText(houseInviteCode)
      setNotice('Código de convite copiado.')
    } catch (error) {
      setInviteError(errorText(error))
    }
  }

  function shareList() {
    const text = [
      `Lista de compras — ${selectedHouse?.name ?? 'minha casa'}:`,
      ...needsShopping.map((item) => `- ${item.name} (${item.status})`),
    ].join('\n')
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      '_blank',
      'noopener,noreferrer',
    )
  }

  function openActivityItem(itemId: string) {
    setShowHouseHub(false)
    setFilter('todos')
    requestAnimationFrame(() => {
      document
        .getElementById(`house-item-${itemId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }

  return (
    <main className={user ? 'app-shell' : 'app-shell auth-shell'}>
      <header className="topbar">
        <div className="brand">
          <img className="brand-logo" src="/toca-main.png" alt="" />
          <div>
            <p className="eyebrow">A LISTA DA CASA</p>
            <h1>Toca</h1>
          </div>
        </div>
        <div className="header-actions">
          {user && houses.length > 0 && (
            <RoundedSelect
              id="house-switcher"
              label="Selecionar casa"
              rootClassName="house-picker"
              triggerClassName="house-switcher"
              placement="below"
              value={selectedHouseId}
              options={houses.map((house) => ({
                value: house.id,
                label: house.name,
              }))}
              onChange={(nextHouseId) => {
                setShowHouseHub(false)
                selectedHouseIdRef.current = nextHouseId
                setSelectedHouseId(nextHouseId)
                setHouseInviteCode(null)
                setInviteError('')
                setItems([])
                setMembers([])
                setItemsLoading(true)
                setMembersLoading(true)
                setItemsError('')
                setMembersError('')
              }}
            />
          )}
          {user && selectedHouseId && (
            <ActivityBell
              key={`${selectedHouseId}:${user.uid}`}
              houseId={selectedHouseId}
              uid={user.uid}
              onOpenItem={openActivityItem}
            />
          )}
          {user && (
            <button
              className="sign-out-button"
              type="button"
              onClick={handleSignOut}
            >
              Sair
            </button>
          )}
          <button
            className="theme-toggle"
            type="button"
            onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
            aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
            title={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
            aria-pressed={theme === 'dark'}
          >
            <ThemeIcon theme={theme} />
          </button>
        </div>
      </header>

      {user && isAndroidApp() && !pushEnabled && (
        <aside className="android-notification-banner">
          <span>Ative os avisos para receber notificações sobre os itens da casa.</span>
          <button
            className="sign-out-button"
            type="button"
            onClick={() => void handleEnablePush()}
            disabled={registeringPush}
          >
            {registeringPush ? 'Ativando...' : 'Ativar avisos'}
          </button>
        </aside>
      )}
      {androidUpdate && (
        <aside className="app-update-banner" aria-live="polite">
          <span>
            Toca {androidUpdate.versionName} está disponível.
            {androidUpdate.releaseNotes ? ` ${androidUpdate.releaseNotes}` : ''}
          </span>
          <button
            className="sign-out-button"
            type="button"
            onClick={() => void handleInstallAndroidUpdate()}
            disabled={updatingApp}
          >
            {updatingApp ? 'Baixando...' : 'Atualizar'}
          </button>
        </aside>
      )}
      {updateError && <p className="form-error" role="alert">{updateError}</p>}

      {!isFirebaseConfigured ? (
        <section className="form-panel">
          <h2>Firebase ainda não configurado</h2>
          <p className="form-description">
            Preencha as credenciais do app Web no arquivo <code>.env</code>.
          </p>
        </section>
      ) : authLoading ? (
        <p className="loading-message">Conferindo sua conta...</p>
      ) : authError ? (
        <p className="form-error" role="alert">{authError}</p>
      ) : !user ? (
        <AuthPanel onDisplayNameChange={setDisplayName} />
      ) : !displayName ? (
        <ProfileNamePanel onSave={handleSaveDisplayName} />
      ) : housesLoading ? (
        <p className="loading-message">Carregando suas casas...</p>
      ) : housesError ? (
        <p className="form-error" role="alert">
          Não foi possível carregar suas casas: {housesError}
        </p>
      ) : houses.length === 0 || showHouseHub ? (
        <HouseHubPanel
          onCreate={handleCreateHouse}
          onJoin={handleJoinHouse}
          errorMessage={actionError}
          notice={notice}
          onBack={houses.length > 0 ? () => setShowHouseHub(false) : undefined}
        />
      ) : selectedHouse ? (
        <>
              <section className="shopping-card" aria-labelledby="shopping-title">
                <div className="card-topline">
                  <p>NA PRÓXIMA COMPRA TRAZER</p>
                  <span className="bag-icon"><BagIcon /></span>
                </div>
                <div className="shopping-summary">
                  <h2 id="shopping-title">
                    <strong>{needsShopping.length}</strong>{' '}
                    {needsShopping.length === 1 ? 'item' : 'itens'}
                  </h2>
                  <span className="summary-caption">
                    {needsShopping.length
                      ? 'A toca está quase abastecida'
                      : 'Tudo em ordem por aqui'}
                  </span>
                </div>

                {needsShopping.length > 0 && (
                  <ul className="shopping-preview">
                    {needsShopping.slice(0, 3).map((item) => (
                      <li key={item.id}>
                        <span className="item-dot" />
                        <span className="preview-name">
                          <strong>{item.name}</strong>
                          <small>
                            {item.status === 'pouco' ? 'tem pouco' : 'acabou'}
                          </small>
                        </span>
                        <button
                          className="bought-button"
                          type="button"
                          onClick={() => void updateStatus(item.id, 'tem')}
                          aria-label={`Marcar ${item.name} como comprado`}
                          title="Marcar como comprado"
                        >
                          <CheckIcon />
                        </button>
                      </li>
                    ))}
                    {needsShopping.length > 3 && (
                      <li className="more-items">
                        + {needsShopping.length - 3}{' '}
                        {needsShopping.length - 3 === 1 ? 'item' : 'itens'} na lista
                      </li>
                    )}
                  </ul>
                )}

                <button
                  className="share-button"
                  type="button"
                  onClick={shareList}
                  disabled={needsShopping.length === 0}
                >
                  <span aria-hidden="true">↗</span>
                  Mandar lista no WhatsApp
                </button>
              </section>

              <section className="house-tools" aria-label="Moradores e notificações">
                <details className="member-management">
                  <summary>Moradores ({members.length})</summary>
                  {membersLoading ? (
                    <p className="form-description">Carregando moradores...</p>
                  ) : membersError ? (
                    <p className="form-error" role="alert">{membersError}</p>
                  ) : (
                    <>
                      {selectedHouse.role === 'owner' && (
                        <div className="member-form invite-form">
                          <span className="invite-label">Código para convidar moradores</span>
                          <p className="member-help">
                            Compartilhe este código com quem deve entrar na casa.
                          </p>
                          {houseInviteCode ? (
                            <div className="invite-code-row">
                              <code>{houseInviteCode}</code>
                              <button
                                className="text-button"
                                type="button"
                                onClick={() => void copyHouseInvite()}
                              >
                                Copiar
                              </button>
                            </div>
                          ) : (
                            <p className="member-help">
                              Gere um código para permitir a entrada de moradores.
                            </p>
                          )}
                          {inviteError && (
                            <p className="form-error" role="alert">{inviteError}</p>
                          )}
                          <button
                            className="text-button invite-generate-button"
                            type="button"
                            onClick={() => void handleCreateHouseInvite()}
                            disabled={inviteLoading}
                          >
                            {inviteLoading
                              ? 'Gerando...'
                              : houseInviteCode
                                ? 'Gerar novo código'
                                : 'Gerar código'}
                          </button>
                          {houseInviteCode && (
                            <small>Gerar outro código invalida o atual.</small>
                          )}
                        </div>
                      )}
                      <ul className="member-list">
                        {members.map((member) => (
                          <li key={member.uid}>
                            <span>
                              {member.uid === user.uid
                                ? member.role === 'owner'
                                  ? 'Você'
                                  : displayName
                                : member.displayName || 'Morador'}
                              <small>{member.role === 'owner' ? 'Responsável' : 'Morador'}</small>
                            </span>
                            {selectedHouse.role === 'owner'
                              && member.role !== 'owner'
                              && (
                                <button
                                  className="text-button danger-button"
                                  type="button"
                                  onClick={() => void handleRemoveMember(member.uid)}
                                >
                                  Remover
                                </button>
                              )}
                          </li>
                        ))}
                      </ul>
                      {selectedHouse.role === 'owner' && (
                        <button
                          className="text-button danger-button"
                          type="button"
                          onClick={() => {
                            setDeleteHouseError('')
                            setHousePendingDelete(selectedHouse)
                          }}
                        >
                          Apagar casa
                        </button>
                      )}
                    </>
                  )}
                </details>
                <p className="form-description">
                  Avisos de mudanças aparecem aqui enquanto o app estiver aberto.
                </p>
              </section>

              {actionError && <p className="form-error" role="alert">{actionError}</p>}
              {notice && <p className="status-message" role="status">{notice}</p>}
              {itemsError && (
                <p className="form-error" role="alert">
                  Não foi possível carregar os itens: {itemsError}
                </p>
              )}
              {itemsLoading ? (
                <p className="loading-message">Carregando a lista...</p>
              ) : (
                <section className="inventory" aria-label="Itens da casa">
                  <nav className="filters" aria-label="Filtrar itens">
                    {filters.map((option) => (
                      <button
                        key={option.id}
                        className={filter === option.id ? 'filter active' : 'filter'}
                        type="button"
                        onClick={() => setFilter(option.id)}
                        aria-pressed={filter === option.id}
                      >
                        {option.label}
                        {option.id !== 'todos' && (
                          <span className="filter-count">
                            {items.filter((item) => item.status === option.id).length}
                          </span>
                        )}
                      </button>
                    ))}
                  </nav>

                  {Object.keys(groupedItems).length > 0 ? (
                    Object.entries(groupedItems).map(([category, categoryItems]) => (
                      <section className="category" key={category}>
                        <h2 className="category-title">
                          {category}
                          <span>{categoryItems.length}</span>
                        </h2>
                        <ul className="item-list">
                          {categoryItems.map((item) => (
                            <li
                              className="item-row"
                              id={`house-item-${item.id}`}
                              key={item.id}
                              onPointerDown={(event) => startItemLongPress(item, event)}
                              onPointerMove={moveItemLongPress}
                              onPointerUp={cancelItemLongPress}
                              onPointerLeave={cancelItemLongPress}
                              onPointerCancel={cancelItemLongPress}
                              onContextMenu={(event) => {
                                if (
                                  selectedHouse?.role === 'owner'
                                  || item.createdBy === user?.uid
                                ) {
                                  event.preventDefault()
                                }
                              }}
                            >
                              <span className="item-name">{item.name}</span>
                              <div className="item-controls">
                                <RoundedSelect
                                  id={`item-status-${item.id}`}
                                  label={`Status de ${item.name}`}
                                  rootClassName="status-picker"
                                  triggerClassName={`status-select status-${item.status}`}
                                  placement="below"
                                  value={item.status}
                                  options={itemStatusOptions}
                                  onChange={(status) => {
                                    if (isItemStatus(status)) {
                                      void updateStatus(item.id, status)
                                    }
                                  }}
                                />
                                {item.status !== 'tem' && (
                                  <button
                                    className="row-bought"
                                    type="button"
                                    onClick={() => void updateStatus(item.id, 'tem')}
                                    aria-label={`Marcar ${item.name} como comprado`}
                                    title="Marcar como comprado"
                                  >
                                    <CheckIcon />
                                  </button>
                                )}
                              </div>
                            </li>
                          ))}
                        </ul>
                      </section>
                    ))
                  ) : (
                    <p className="empty-state">
                      {items.length === 0
                        ? 'Adicione o primeiro item da casa.'
                        : 'Nenhum item neste filtro.'}
                    </p>
                  )}

                  <form className="new-item-form" onSubmit={handleAddItem}>
                    <label className="sr-only" htmlFor="new-item">
                      Adicionar item
                    </label>
                    <RoundedSelect
                      id="new-item-category"
                      label="Categoria do item"
                      rootClassName="category-picker"
                      triggerClassName="category-select"
                      placement="above"
                      value={newItemCategory}
                      options={itemCategoryOptions}
                      onChange={setNewItemCategory}
                    />
                    <input
                      id="new-item"
                      value={newItemName}
                      onChange={(event) => setNewItemName(event.target.value)}
                      placeholder="Novo item (ex: amaciante)"
                      maxLength={80}
                      required
                    />
                    <button type="submit" aria-label="Adicionar item">
                      <svg viewBox="0 0 16 16" aria-hidden="true">
                        <path d="M8 3v10M3 8h10" />
                      </svg>
                    </button>
                  </form>
                </section>
              )}

              <button
                className="text-button create-house-button"
                type="button"
                onClick={() => setShowHouseHub(true)}
              >
                Adicionar ou entrar em outra casa
              </button>
        </>
      ) : (
        <p className="loading-message">Selecionando uma casa...</p>
      )}

      <footer className="footer-note" aria-label="Frase para inspirar">
        <div key={footerQuoteIndex} className="footer-quote">
          <span className="footer-quote__text">
            “{footerQuotes[footerQuoteIndex].text}”
          </span>
          <cite className="footer-quote__author">
            — {footerQuotes[footerQuoteIndex].author}
          </cite>
        </div>
      </footer>

      {itemPendingDelete && (
        <div
          className="delete-confirm-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setItemPendingDelete(null)
            }
          }}
        >
          <section
            className="delete-confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-confirm-title"
            aria-describedby="delete-confirm-description"
          >
            <div className="delete-confirm-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" />
              </svg>
            </div>
            <h2 id="delete-confirm-title">Excluir item?</h2>
            <p id="delete-confirm-description">
              <strong>{itemPendingDelete.name}</strong> será removido da lista da casa.
            </p>
            <div className="delete-confirm-actions">
              <button
                ref={deleteDialogCancelRef}
                className="delete-cancel-button"
                type="button"
                onClick={() => setItemPendingDelete(null)}
              >
                Cancelar
              </button>
              <button
                ref={deleteDialogConfirmRef}
                className="delete-confirm-button"
                type="button"
                onClick={() => void confirmItemDeletion()}
              >
                Excluir item
              </button>
            </div>
          </section>
        </div>
      )}

      {housePendingDelete && (
        <div
          className="delete-confirm-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget && !deletingHouse) {
              setHousePendingDelete(null)
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !deletingHouse) {
              setHousePendingDelete(null)
            }
          }}
        >
          <section
            className="delete-confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-house-title"
            aria-describedby="delete-house-description"
          >
            <h2 id="delete-house-title">Apagar casa?</h2>
            <p id="delete-house-description">
              <strong>{housePendingDelete.name}</strong> e toda a lista serão
              apagadas para todos os moradores. Não dá para desfazer.
            </p>
            {deleteHouseError && (
              <p className="form-error" role="alert">
                Não foi possível apagar a casa: {deleteHouseError}
              </p>
            )}
            <div className="delete-confirm-actions">
              <button
                autoFocus
                className="delete-cancel-button"
                type="button"
                onClick={() => setHousePendingDelete(null)}
                disabled={deletingHouse}
              >
                Cancelar
              </button>
              <button
                className="delete-confirm-button"
                type="button"
                onClick={() => void confirmHouseDeletion()}
                disabled={deletingHouse}
              >
                {deletingHouse ? 'Apagando...' : 'Apagar casa'}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}

export default App
