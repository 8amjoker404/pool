import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  cancelAdminPool,
  createAdminPool,
  deleteAdminPool,
  fetchAdminPools,
  lockAdminPool,
  setAdminPoolResult,
  settleAdminPool,
  updateAdminPool,
} from '../../../api/adminPoolApi'
import { fetchAdminCategories } from '../../../api/categoryApi'
import Toast from '../../../components/toast/Toast'
import { formatCurrencyAmount } from '../../../utils/currency'
import styles from './AdminPools.module.css'

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const INITIAL_FORM = {
  title: '',
  description: '',
  category_id: '',
  currency_id: '1',
  min_stake: '0',
  platform_fee_percent: '0',
  start_date: '',
  start_time: '',
  lock_date: '',
  lock_time: '',
  status: 'pending',
  options: [
    { id: 'option-1', value: 'Option 1' },
    { id: 'option-2', value: 'Option 2' },
  ],
}

const CURRENCIES = [
  { id: 1, label: 'USD' },
  { id: 2, label: 'NGN' },
  { id: 3, label: 'CRYPTO' },
]

const TEST_POOL_TEMPLATES = [
  {
    id: 'match-winner', label: 'Match winner', title: 'Test Pool #001 — Nigeria vs Ghana Match Winner',
    category: 'soccer', date: '2026-12-12', start: '17:00', lock: '16:45',
    description: 'Predict the winner of this international football matchup. Select Nigeria to win, Ghana to win, or a draw. Submit your prediction before the pool locks. Winners share the eligible prize pool according to the published payout rules.',
    options: ['Nigeria wins', 'Ghana wins', 'Draw'],
  },
  {
    id: 'total-goals', label: 'Total goals', title: 'Test Pool #002 — Nigeria vs Ghana Total Goals',
    category: 'soccer', date: '2026-12-12', start: '17:00', lock: '16:45',
    description: 'Test a pre-match total-goals market. Choose whether the match has more or fewer than 2.5 goals, or is abandoned with no result.',
    options: ['Over 2.5 goals', 'Under 2.5 goals', 'Match abandoned'],
  },
  {
    id: 'first-goal', label: 'First goal', title: 'Test Pool #003 — First Goal Scorer Team',
    category: 'soccer', date: '2026-12-12', start: '17:00', lock: '16:45',
    description: 'Test a first-goal market for the Nigeria versus Ghana match.',
    options: ['Nigeria scores first', 'Ghana scores first', 'No goal scored'],
  },
  {
    id: 'reality-show', label: 'Reality show', title: 'Test Pool #004 — Reality Show Winner',
    category: 'reality show', date: '2026-12-13', start: '20:00', lock: '19:45',
    description: 'Test a reality-show winner pool. Pick the contestant who will win the finale before voting locks.',
    options: ['Contestant A', 'Contestant B', 'Contestant C', 'Wildcard contestant'],
  },
]

const EXISTING_POOL_TABS = [
  { id: 'open', label: 'Open pools' },
  { id: 'pending', label: 'Pending Pools' },
  { id: 'upcoming', label: 'Upcoming Pools' },
  { id: 'results', label: 'Needs result' },
  { id: 'settled', label: 'Settled' },
  { id: 'cancelled', label: 'Cancelled Pools' },
]

function combineDateTime(date, time) {
  if (!date || !time) {
    return ''
  }

  return `${date}T${time}`
}

function parseDateValue(dateValue) {
  if (!dateValue) {
    return null
  }

  const [year, month, day] = dateValue.split('-').map(Number)

  if (!year || !month || !day) {
    return null
  }

  return new Date(year, month - 1, day)
}

function formatDateValue(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatHumanDate(dateValue) {
  const parsed = parseDateValue(dateValue)

  if (!parsed) {
    return 'Choose a date'
  }

  return parsed.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function buildCalendarDays(monthValue) {
  const [year, month] = monthValue.split('-').map(Number)
  const firstDay = new Date(year, month - 1, 1)
  const firstWeekday = firstDay.getDay()
  const daysInMonth = new Date(year, month, 0).getDate()
  const cells = []

  for (let index = 0; index < firstWeekday; index += 1) {
    cells.push(null)
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(formatDateValue(new Date(year, month - 1, day)))
  }

  while (cells.length % 7 !== 0) {
    cells.push(null)
  }

  return cells
}

function shiftMonth(monthValue, delta) {
  const [year, month] = monthValue.split('-').map(Number)
  const nextDate = new Date(year, month - 1 + delta, 1)
  return `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}`
}

function formatMonthHeading(monthValue) {
  const [year, month] = monthValue.split('-').map(Number)
  return `${MONTH_NAMES[month - 1]} ${year}`
}

function splitTimeParts(timeValue) {
  const [hour = '09', minute = '00'] = timeValue.split(':')
  return { hour, minute }
}

function formatAdminDate(value) {
  if (!value) return 'Not set'

  return new Date(value).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function getPoolTab(pool) {
  if (pool.status === 'cancelled') return 'cancelled'
  if (pool.status === 'settled') return 'settled'
  if (['locked', 'awaiting_result'].includes(pool.status)) return 'results'
  if (pool.status === 'open') return 'open'
  if (pool.status === 'pending' && pool.start_time && new Date(pool.start_time) > new Date()) return 'upcoming'
  if (pool.status === 'pending') return 'pending'

  return 'pending'
}

function getPoolUserId(pool) {
  return pool.created_by_id || pool.user_id || pool.creator_id || pool.id
}

function getPoolUserName(pool) {
  return pool.created_by_name || pool.user_name || pool.creator_name || 'Admin'
}

function createSampleForm(template, categories) {
  const category = categories.find((item) => {
    const name = String(item.name || '').trim().toLowerCase()
    return template.category === 'soccer'
      ? name === 'soccer' || name === 'football'
      : name === template.category
  })

  return {
    ...INITIAL_FORM,
    title: template.title,
    description: template.description,
    category_id: String(category?.id || categories.find((item) => item.is_active)?.id || ''),
    currency_id: '2',
    min_stake: '1000',
    platform_fee_percent: '5',
    start_date: template.date,
    start_time: template.start,
    lock_date: template.date,
    lock_time: template.lock,
    status: 'open',
    options: template.options.map((value, index) => ({ id: `sample-${template.id}-${index}`, value })),
  }
}

function getStatusClassName(status) {
  if (status === 'cancelled') return styles.statusCancelled
  if (status === 'settled') return styles.statusCompleted
  if (status === 'locked' || status === 'awaiting_result') return styles.statusLocked
  return styles.statusOpen
}

function PoolDateTimePicker({
  label,
  dateValue,
  timeValue,
  onDateChange,
  onTimeChange,
  minDate,
  hint,
}) {
  const initialMonth = dateValue ? dateValue.slice(0, 7) : formatDateValue(new Date()).slice(0, 7)
  const [isOpen, setIsOpen] = useState(false)
  const [visibleMonth, setVisibleMonth] = useState(initialMonth)

  const { hour, minute } = splitTimeParts(timeValue)
  const minDateValue = minDate || ''
  const calendarDays = buildCalendarDays(visibleMonth)

  return (
    <div className={styles.dateTimeField}>
      <span>{label}</span>
      <button
        className={styles.dateTimeTrigger}
        type="button"
        onClick={() => {
          if (!isOpen) {
            setVisibleMonth(
              (dateValue || minDateValue || formatDateValue(new Date())).slice(0, 7),
            )
          }
          setIsOpen((current) => !current)
        }}
      >
        <span className={styles.dateTimeTriggerText}>
          <strong>{formatHumanDate(dateValue)}</strong>
          <small>{timeValue || 'Set time'}</small>
        </span>
        <span className={styles.dateTimeTriggerIcon}>{isOpen ? '−' : '+'}</span>
      </button>

      {isOpen ? (
        <div className={styles.dateTimePanel}>
          <div className={styles.calendarHeader}>
            <button
              className={styles.calendarNavButton}
              type="button"
              onClick={() => setVisibleMonth((current) => shiftMonth(current, -1))}
            >
              Prev
            </button>
            <strong>{formatMonthHeading(visibleMonth)}</strong>
            <button
              className={styles.calendarNavButton}
              type="button"
              onClick={() => setVisibleMonth((current) => shiftMonth(current, 1))}
            >
              Next
            </button>
          </div>

          <div className={styles.weekdayRow}>
            {WEEKDAY_LABELS.map((dayLabel) => (
              <span key={dayLabel}>{dayLabel}</span>
            ))}
          </div>

          <div className={styles.calendarGrid}>
            {calendarDays.map((dayValue, index) => {
              if (!dayValue) {
                return <span className={styles.calendarSpacer} key={`empty-${index}`} />
              }

              const isSelected = dayValue === dateValue
              const isDisabled = Boolean(minDateValue) && dayValue < minDateValue

              return (
                <button
                  className={`${styles.calendarDay} ${isSelected ? styles.calendarDaySelected : ''}`}
                  disabled={isDisabled}
                  key={dayValue}
                  type="button"
                  onClick={() => {
                    onDateChange(dayValue)
                    setVisibleMonth(dayValue.slice(0, 7))
                  }}
                >
                  {dayValue.slice(-2).replace(/^0/, '')}
                </button>
              )
            })}
          </div>

          <div className={styles.timePickerRow}>
            <label className={styles.timeSelectField}>
              <span>Hour</span>
              <select
                value={hour}
                onChange={(event) => onTimeChange(`${event.target.value}:${minute}`)}
              >
                {Array.from({ length: 24 }, (_, index) => {
                  const value = String(index).padStart(2, '0')
                  return (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  )
                })}
              </select>
            </label>

            <label className={styles.timeSelectField}>
              <span>Minute</span>
              <select
                value={minute}
                onChange={(event) => onTimeChange(`${hour}:${event.target.value}`)}
              >
                {Array.from({ length: 60 }, (_, index) => {
                  const value = String(index).padStart(2, '0')
                  return (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  )
                })}
              </select>
            </label>
          </div>

          <p className={styles.fieldHint}>{hint}</p>
        </div>
      ) : null}
    </div>
  )
}

function toPayload(form) {
  return {
    title: form.title.trim(),
    description: form.description.trim(),
    category_id: Number(form.category_id),
    currency_id: Number(form.currency_id),
    min_stake: Number(form.min_stake),
    platform_fee_percent: Number(form.platform_fee_percent),
    start_time: combineDateTime(form.start_date, form.start_time),
    lock_time: combineDateTime(form.lock_date, form.lock_time),
    status: form.status,
    options: form.options
      .map((option) => option.value.trim())
      .filter(Boolean)
      .map((optionLabel, index) => ({
        option_label: optionLabel,
        option_key: optionLabel.toLowerCase().replace(/\s+/g, '_'),
        sort_order: index + 1,
      })),
  }
}

export default function AdminPools({ view = 'create' }) {
  const showCreate = view !== 'existing'
  const showExisting = view !== 'create'
  const [pools, setPools] = useState([])
  const [categories, setCategories] = useState([])
  const [form, setForm] = useState(INITIAL_FORM)
  const [winningOptionIds, setWinningOptionIds] = useState({})
  const [updatingStatusIds, setUpdatingStatusIds] = useState({})
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)
  const [creating, setCreating] = useState(false)
  const [activeExistingTab, setActiveExistingTab] = useState('open')

  async function loadPools() {
    setLoading(true)
    try {
      const nextPools = await fetchAdminPools()
      setPools(nextPools)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load pools.')
    } finally {
      setLoading(false)
    }
  }

  async function loadCategories() {
    try {
      const nextCategories = await fetchAdminCategories()
      setCategories(nextCategories)
      setForm((current) => ({
        ...current,
        category_id:
          current.category_id || String(nextCategories.find((item) => item.is_active)?.id || ''),
      }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load categories.')
    }
  }

  useEffect(() => {
    loadPools()
    loadCategories()
  }, [])

  const visibleExistingPools = pools.filter((pool) => getPoolTab(pool) === activeExistingTab)
  const currencyIsCrypto = form.currency_id === '3'

  const handleCreatePool = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')

    try {
      const payload = toPayload(form)

      if (payload.options.length < 2) {
        setError('At least two pool options are required.')
        return
      }

      if (!payload.start_time && payload.lock_time) {
        setError('Set the event start when adding an entry lock time.')
        return
      }

      setCreating(true)
      const response = await createAdminPool(payload)
      setPools((current) => [response.pool, ...current])
      setForm(() => ({
        ...INITIAL_FORM,
        category_id: String(categories.find((item) => item.is_active)?.id || ''),
      }))
      setSuccess('Pool created successfully.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create pool.')
    } finally {
      setCreating(false)
    }
  }

  const runPoolAction = async (poolId, action, successMessage) => {
    setError('')
    setSuccess('')
    setUpdatingStatusIds((current) => ({ ...current, [poolId]: true }))

    try {
      await action()
      await loadPools()
      setSuccess(successMessage)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pool action failed.')
    } finally {
      setUpdatingStatusIds((current) => {
        const next = { ...current }
        delete next[poolId]
        return next
      })
    }
  }

  const handleStatusChange = async (poolId, status) => {
    setError('')
    setSuccess('')
    setUpdatingStatusIds((current) => ({ ...current, [poolId]: true }))

    try {
      await updateAdminPool(poolId, { status })
      await loadPools()
      setSuccess(status === 'open' ? 'Pool started and is now open to entries.' : 'Pool status updated.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update pool status.')
    } finally {
      setUpdatingStatusIds((current) => {
        const next = { ...current }
        delete next[poolId]
        return next
      })
    }
  }

  const handleDeletePool = async (pool) => {
    if (Number(pool.total_pool_entries || 0) > 0) return

    const confirmed = window.confirm(
      `Permanently delete “${pool.title}”? This pool has no entries and cannot be restored.`,
    )
    if (!confirmed) return

    await runPoolAction(pool.id, () => deleteAdminPool(pool.id), 'Pool deleted.')
  }

  return (
    <section className={styles.section}>
      <Toast
        message={error || success}
        type={error ? 'error' : 'success'}
        onClose={() => {
          setError('')
          setSuccess('')
        }}
      />

      <div className={styles.pageHeader}>
        <div>
          <p className={styles.eyebrow}>Pool Management</p>
          <h2 className={styles.title}>
            {showCreate && !showExisting ? 'Create a new pool' : 'Pool operations'}
          </h2>
          <p className={styles.subtitle}>
            {showCreate && !showExisting
              ? 'Set up a new pool with options, timing, and category details.'
              : 'Start pools, close entries, record winners, and settle payouts from one workspace.'}
          </p>
        </div>
        {showExisting ? (
          <Link className={styles.headerAction} to="/admin/pools/create">
            <span aria-hidden="true">＋</span> Create pool
          </Link>
        ) : null}
      </div>

      <div className={`${styles.layout} ${!showCreate || !showExisting ? styles.layoutSingle : ''}`}>
        {showCreate ? (
        <form className={styles.createCard} onSubmit={handleCreatePool} noValidate>
          <div className={styles.cardHeader}>
            <h3>Create pool</h3>
            <span>New entry</span>
          </div>

          <div className={styles.samplePanel}>
            <div className={styles.sampleIntro}>
              <strong>Testing shortcuts</strong>
              <span>Load one of four editable test pool templates.</span>
            </div>
            <div className={styles.sampleButtons}>
              {TEST_POOL_TEMPLATES.map((template) => (
                <button
                  className={styles.sampleButton}
                  key={template.id}
                  type="button"
                  onClick={() => {
                    setForm(createSampleForm(template, categories))
                    setError('')
                    setSuccess('Sample pool loaded. Review the details, then create it.')
                  }}
                >
                  {template.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.grid}>
            <label className={styles.field}>
              <span>Title</span>
              <input
                value={form.title}
                onChange={(event) => setForm({ ...form, title: event.target.value })}
                placeholder="Chelsea vs Arsenal"
              />
            </label>

            <label className={styles.field}>
              <span>Category</span>
              <select
                value={form.category_id}
                onChange={(event) => setForm({ ...form, category_id: event.target.value })}
              >
                <option value="" disabled>
                  Select category
                </option>
                {categories
                  .filter((category) => category.is_active)
                  .map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name} ({category.type})
                    </option>
                  ))}
              </select>
            </label>

            <label className={styles.field}>
              <span>Currency</span>
              <select
                value={form.currency_id}
                onChange={(event) => setForm({ ...form, currency_id: event.target.value })}
              >
                {CURRENCIES.map((currency) => (
                  <option key={currency.id} value={currency.id}>
                    {currency.label}
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.field}>
              <span>Status</span>
              <select
                value={form.status}
                onChange={(event) => setForm({ ...form, status: event.target.value })}
              >
                <option value="pending">pending</option>
                <option value="open">open</option>
              </select>
            </label>

            <label className={styles.field}>
              <span>Minimum stake</span>
              <input
                value={form.min_stake}
                onChange={(event) => setForm({ ...form, min_stake: event.target.value })}
                type="number"
                min="0"
                step={currencyIsCrypto ? '0.00000001' : '0.01'}
              />
            </label>

            <label className={styles.field}>
              <span>Platform fee %</span>
              <input
                value={form.platform_fee_percent}
                onChange={(event) =>
                  setForm({ ...form, platform_fee_percent: event.target.value })
                }
                type="number"
                min="0"
                max="100"
                step="0.01"
              />
            </label>

            <label className={`${styles.field} ${styles.fieldWide}`}>
              <span>Description</span>
              <textarea
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                rows="4"
                placeholder="Add event details for users."
              />
            </label>

            <div className={styles.field}>
              <PoolDateTimePicker
                dateValue={form.start_date}
                hint="Scheduled match or event start time."
                label="Event start"
                onDateChange={(value) => setForm({ ...form, start_date: value })}
                onTimeChange={(value) => setForm({ ...form, start_time: value })}
                timeValue={form.start_time}
              />
            </div>

            <div className={styles.field}>
              <PoolDateTimePicker
                dateValue={form.lock_date}
                hint="Entries stop at this time, usually before the event starts."
                label="Lock time"
                onDateChange={(value) => setForm({ ...form, lock_date: value })}
                onTimeChange={(value) => setForm({ ...form, lock_time: value })}
                timeValue={form.lock_time}
              />
            </div>

          </div>

          <div className={styles.optionsCard}>
            <div className={styles.cardHeader}>
              <h4>Pool options</h4>
              <button
                className={styles.ghostButton}
                type="button"
                onClick={() =>
                  setForm((current) => ({
                    ...current,
                    options: [
                      ...current.options,
                      {
                        id: `option-${Date.now()}-${current.options.length + 1}`,
                        value: `Option ${current.options.length + 1}`,
                      },
                    ],
                  }))
                }
              >
                Add option
              </button>
            </div>

            <div className={styles.optionList}>
              {form.options.map((option, index) => (
                <div className={styles.optionRow} key={option.id}>
                  <span className={styles.optionIndex}>#{index + 1}</span>
                  <input
                    value={option.value}
                    onChange={(event) => {
                      const nextOptions = [...form.options]
                      nextOptions[index] = {
                        ...nextOptions[index],
                        value: event.target.value,
                      }
                      setForm({ ...form, options: nextOptions })
                    }}
                    placeholder={`Option ${index + 1}`}
                  />
                  <button
                    className={styles.removeButton}
                    type="button"
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        options: current.options.filter((_, optionIndex) => optionIndex !== index),
                      }))
                    }
                    disabled={form.options.length <= 2}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>

          <button className={styles.primaryButton} type="submit" disabled={creating}>
            {creating ? 'Creating pool...' : 'Create Pool'}
          </button>
        </form>
        ) : null}

        {showExisting ? (
        <div className={styles.listCard}>
          <div className={styles.tableTabs} aria-label="Existing pool filters">
            {EXISTING_POOL_TABS.map((tab) => (
              <button
                className={
                  activeExistingTab === tab.id
                    ? `${styles.tableTab} ${styles.tableTabActive}`
                    : styles.tableTab
                }
                key={tab.id}
                type="button"
                onClick={() => setActiveExistingTab(tab.id)}
              >
                {tab.label}
                <span className={styles.tabCount}>
                  {pools.filter((pool) => getPoolTab(pool) === tab.id).length}
                </span>
              </button>
            ))}
          </div>

          <div className={styles.adminTableWrap}>
            <table className={styles.adminPoolTable}>
              <thead>
                <tr>
                  <th>Pool</th>
                  <th>Created by</th>
                  <th>Schedule</th>
                  <th>Min stake</th>
                  <th>Pool activity</th>
                  <th>Settlement</th>
                  <th>Status</th>
                  <th>Operations</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="8" className={styles.tableEmpty}>Loading pools...</td>
                  </tr>
                ) : null}
                {!loading && visibleExistingPools.length === 0 ? (
                  <tr>
                    <td colSpan="8" className={styles.tableEmpty}>No pools found for this view.</td>
                  </tr>
                ) : null}
                {!loading && visibleExistingPools.map((pool) => {
                  const totalWagered = Number(pool.total_pool_amount || 0)
                  const platformFeePercent = Number(pool.platform_fee_percent || 0)
                  const selectedWinningOptionId = Number(winningOptionIds[pool.id] || pool.winning_option_id || 0)
                  const options = pool.options || []
                  const selectedWinningOption = options.find(
                    (option) => Number(option.id) === selectedWinningOptionId,
                  )
                  const totalWinningStake = Number(selectedWinningOption?.total_staked || 0)
                  const totalLosingStake = selectedWinningOption
                    ? Math.max(totalWagered - totalWinningStake, 0)
                    : 0
                  const platformFee = (totalLosingStake * platformFeePercent) / 100
                  const winnerPayoutPool = selectedWinningOption
                    ? totalWinningStake + Math.max(totalLosingStake - platformFee, 0)
                    : 0
                  const canSetWinner = ['locked', 'awaiting_result'].includes(pool.status)
                  const canCancelPool = !['settled', 'cancelled'].includes(pool.status)
                  const isBusy = Boolean(updatingStatusIds[pool.id])
                  const entryCount = Number(pool.total_pool_entries || 0)

                  return (
                    <tr key={pool.id}>
                      <td className={styles.poolTitleCell}>
                        <strong>{pool.title}</strong>
                        <span className={styles.cellSubtext}>{pool.category_name || pool.category_type || 'Uncategorized'} · {pool.currency_code || 'Currency'}</span>
                      </td>
                      <td>
                        <strong className={styles.cellPrimary}>{getPoolUserName(pool)}</strong>
                        <span className={styles.cellSubtext}>ID {getPoolUserId(pool)}</span>
                      </td>
                      <td>
                        <span className={styles.cellPrimary}>{formatAdminDate(pool.start_time)}</span>
                        <span className={styles.cellSubtext}>Locks {formatAdminDate(pool.lock_time)}</span>
                      </td>
                      <td>
                        <strong className={styles.cellPrimary}>{formatCurrencyAmount(pool.min_stake, pool.currency_code, pool.currency_decimal_places)}</strong>
                      </td>
                      <td>
                        <strong className={styles.cellPrimary}>{formatCurrencyAmount(totalWagered, pool.currency_code, pool.currency_decimal_places)}</strong>
                        <span className={styles.cellSubtext}>{Number(pool.total_pool_entries || 0).toLocaleString()} entries</span>
                      </td>
                      <td>
                        {selectedWinningOption ? (
                          <>
                            <strong className={styles.cellPrimary}>{formatCurrencyAmount(winnerPayoutPool, pool.currency_code, pool.currency_decimal_places)}</strong>
                            <span className={styles.cellSubtext}>Fee {formatCurrencyAmount(platformFee, pool.currency_code, pool.currency_decimal_places)} · {platformFeePercent}%</span>
                          </>
                        ) : <span className={styles.cellSubtext}>Winner not selected</span>}
                      </td>
                      <td>
                        <span className={`${styles.tableStatus} ${getStatusClassName(pool.status)}`}>
                          {pool.status === 'awaiting_result' ? 'Needs result' : pool.status === 'locked' ? 'Closed' : pool.status}
                        </span>
                      </td>
                      <td className={styles.operationsCell}>
                        {pool.status === 'pending' ? (
                          <button className={styles.startPoolButton} disabled={isBusy} type="button" onClick={() => handleStatusChange(pool.id, 'open')}>
                            {isBusy ? 'Starting…' : 'Start pool'}
                          </button>
                        ) : null}
                        {pool.status === 'open' ? (
                          <button className={styles.lockTableButton} disabled={isBusy} type="button" onClick={() => runPoolAction(pool.id, () => lockAdminPool(pool.id), 'Pool closed to new entries.')}>
                            {isBusy ? 'Closing…' : 'Close entries'}
                          </button>
                        ) : null}
                        {canSetWinner ? (
                          <>
                            {pool.status === 'locked' ? (
                              <label className={styles.winnerSelectField}>
                                <span>Winning outcome</span>
                                <select
                                  disabled={isBusy}
                                  value={String(winningOptionIds[pool.id] || pool.winning_option_id || '')}
                                  onChange={(event) => setWinningOptionIds((current) => ({ ...current, [pool.id]: event.target.value }))}
                                >
                                  <option value="">Select outcome</option>
                                  {options.map((option) => (
                                    <option key={option.id} value={option.id}>
                                      {option.option_label} · {formatCurrencyAmount(option.total_staked, pool.currency_code, pool.currency_decimal_places)}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            ) : (
                              <div className={styles.recordedWinner}>
                                <span>Recorded outcome</span>
                                <strong>{selectedWinningOption?.option_label || 'Winner not recorded'}</strong>
                              </div>
                            )}
                            <button
                              className={pool.status === 'locked' ? styles.startPoolButton : styles.settlePoolButton}
                              disabled={isBusy || !selectedWinningOptionId}
                              type="button"
                              onClick={() => runPoolAction(pool.id, async () => {
                                if (pool.status === 'locked') {
                                  await setAdminPoolResult(pool.id, selectedWinningOptionId)
                                  return
                                }
                                await settleAdminPool(pool.id)
                              }, pool.status === 'locked' ? 'Winner recorded. Review it before settling.' : 'Pool settled and payouts processed.')}
                            >
                              {isBusy ? 'Updating…' : pool.status === 'locked' ? 'Record winner' : 'Settle pool'}
                            </button>
                          </>
                        ) : null}
                        {canCancelPool ? (
                          <button className={styles.cancelTableButton} disabled={isBusy} type="button" onClick={() => runPoolAction(pool.id, () => cancelAdminPool(pool.id), 'Pool cancelled and refunded.')}>
                            Cancel pool
                          </button>
                        ) : null}
                        <button
                          className={styles.deleteTableButton}
                          disabled={isBusy || entryCount > 0}
                          title={entryCount > 0 ? 'Pools with entries are retained for transaction history. Cancel to refund active entries.' : 'Permanently delete this empty pool.'}
                          type="button"
                          onClick={() => handleDeletePool(pool)}
                        >
                          Delete pool
                        </button>
                        {!canCancelPool && entryCount > 0 ? <span className={styles.cellSubtext}>Retained for transaction history</span> : null}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
        ) : null}
      </div>
    </section>
  )
}
