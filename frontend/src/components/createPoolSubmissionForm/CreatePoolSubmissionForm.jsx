import { useState } from 'react'
import { FiInfo } from 'react-icons/fi'
import { formatCurrencyAmount, normalizeCurrencyInputValue } from '../../utils/currency'
import styles from './CreatePoolSubmissionForm.module.css'

export default function CreatePoolSubmissionForm({
  categories,
  currencies,
  form,
  setForm,
  selectedFee,
  submitLoading,
  onSubmit,
}) {
  const [draftOption, setDraftOption] = useState('')
  const descriptionLength = form.description.length
  const filledOptionsCount = form.options.filter((item) => item.trim()).length
  const selectedCurrency = currencies.find(
    (currency) => String(currency.id) === String(form.currency_id),
  )

  const handleAddOption = () => {
    if (!draftOption.trim()) {
      return
    }

    setForm((current) => ({
      ...current,
      options: [...current.options, draftOption.trim()],
    }))
    setDraftOption('')
  }

  return (
    <form className={styles.form} onSubmit={onSubmit}>
      <div className={styles.mobileIntro}>
        <h3 className={styles.mobileTitle}>Create Pool</h3>
      </div>

      <label className={styles.field}>
        <span className={styles.label}>Select category</span>
        <select
          className={styles.control}
          value={form.category_id}
          onChange={(event) => setForm((current) => ({ ...current, category_id: event.target.value }))}
        >
          <option value="">Select</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name} ({category.type})
            </option>
          ))}
        </select>
      </label>

      <label className={styles.field}>
        <span className={styles.label}>Event tag</span>
        <div className={styles.tagRow}>
          <input
            className={styles.tagInput}
            type="text"
            value={form.title}
            onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
            placeholder="Who will..."
          />
          <span className={styles.tagType}>Pool</span>
        </div>
      </label>

      <label className={styles.field}>
        <span className={styles.labelWithIcon}>
          Event details
          <span className={styles.infoIcon} aria-hidden="true">
            <FiInfo />
          </span>
        </span>
        <div className={styles.textareaBox}>
          <textarea
            value={form.description}
            onChange={(event) =>
              setForm((current) => ({ ...current, description: event.target.value }))
            }
            placeholder="Describe the event and what the pool is deciding."
            maxLength={150}
            rows={3}
          />
          <span className={styles.counter}>{descriptionLength}/150</span>
        </div>
      </label>

      <div className={styles.desktopGrid}>
        <label className={styles.field}>
          <span className={styles.label}>Wallet currency</span>
          <select
            className={styles.control}
            value={form.currency_id}
            onChange={(event) => setForm((current) => ({ ...current, currency_id: event.target.value }))}
          >
            <option value="">Select currency</option>
            {currencies.map((currency) => (
              <option key={currency.id} value={currency.id}>
                {currency.code} - {currency.name}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.field}>
          <span className={styles.label}>Minimum stake</span>
          <input
            className={styles.control}
            min="0"
            step="0.01"
            type="number"
            value={form.min_stake}
            onChange={(event) => setForm((current) => ({ ...current, min_stake: event.target.value }))}
            onBlur={() =>
              setForm((current) => ({
                ...current,
                min_stake: normalizeCurrencyInputValue(
                  current.min_stake,
                  selectedCurrency?.code,
                  selectedCurrency?.decimal_places,
                ),
              }))
            }
          />
        </label>

        <div className={styles.feeCard}>
          <span>Creation fee</span>
          <strong>
            {selectedFee
              ? formatCurrencyAmount(
                  selectedFee.amount,
                  selectedFee.currency_code,
                  selectedFee.decimal_places,
                )
              : 'Unavailable'}
          </strong>
        </div>
      </div>

      <div className={styles.chips}>
        {form.options.map((option, index) =>
          option.trim() ? (
            <button
              key={`chip-${index + 1}`}
              type="button"
              className={styles.chip}
              onClick={() =>
                setForm((current) => ({
                  ...current,
                  options: current.options.filter((_, optionIndex) => optionIndex !== index),
                }))
              }
            >
              {option}
              <span aria-hidden="true">×</span>
            </button>
          ) : null,
        )}
      </div>

      <div className={styles.optionComposer}>
        <input
          className={styles.optionInput}
          type="text"
          value={draftOption}
          onChange={(event) => setDraftOption(event.target.value)}
          placeholder={`Option ${filledOptionsCount + 1}`}
        />
        <button
          className={styles.addButton}
          type="button"
          disabled={!draftOption.trim()}
          onClick={handleAddOption}
        >
          Add
        </button>
      </div>

      <p className={styles.optionHint}>Tip: users need at least two options to publish a pool.</p>

      <div className={styles.desktopSchedule}>
        <label className={styles.field}>
          <span className={styles.label}>Event date</span>
          <input
            className={styles.control}
            type="date"
            value={form.start_date}
            onChange={(event) => setForm((current) => ({ ...current, start_date: event.target.value }))}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Entry lock date</span>
          <input
            className={styles.control}
            type="date"
            value={form.lock_date}
            onChange={(event) => setForm((current) => ({ ...current, lock_date: event.target.value }))}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Event end date</span>
          <input
            className={styles.control}
            type="date"
            value={form.end_date}
            onChange={(event) => setForm((current) => ({ ...current, end_date: event.target.value }))}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Event start</span>
          <input
            className={styles.control}
            type="time"
            value={form.start_time}
            onChange={(event) => setForm((current) => ({ ...current, start_time: event.target.value }))}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Entry lock time</span>
          <input
            className={styles.control}
            type="time"
            value={form.lock_time}
            onChange={(event) => setForm((current) => ({ ...current, lock_time: event.target.value }))}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Event end time</span>
          <input
            className={styles.control}
            type="time"
            value={form.end_time}
            onChange={(event) => setForm((current) => ({ ...current, end_time: event.target.value }))}
          />
        </label>
      </div>

      <button className={styles.submitButton} disabled={submitLoading} type="submit">
        {submitLoading ? 'Submitting...' : 'Start this Pool'}
      </button>
    </form>
  )
}
