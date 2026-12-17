import { useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Empty } from '../components/ui/Empty'
import { Field, Input } from '../components/ui/Field'
import { FormActions, FormCard } from '../components/ui/FormCard'
import { SectionTitle } from '../components/ui/SectionTitle'
import { Note, Tag } from '../components/ui/Tag'
import { useToast } from '../components/ui/Toast'
import { formText } from '../lib/file'
import { dleft, fmt, today, ymd } from '../lib/format'
import { Icon } from '../lib/icons'
import { usePet } from '../store/PetStore'
import type { Expense } from '../types'

const RETAILERS = ['Checkers Sixty60', 'Petshop Science', 'Absolute Pets', 'Makro', 'Takealot']

/** Categories carry their own colour so the split, the rows and the chips agree. */
const CATEGORIES = [
  { name: 'Food', colour: '#3E9B72' },
  { name: 'Vet', colour: '#C97B4A' },
  { name: 'Grooming', colour: '#7A90BD' },
  { name: 'Other', colour: '#94A288' },
]
const OTHER_COLOUR = '#94A288'
const PAGE = 8

const catColour = (name: string): string =>
  CATEGORIES.find((category) => category.name === name)?.colour ?? OTHER_COLOUR

/** R1 234.56 — cents kept, thousands spaced. */
const rand = (value: number): string => {
  const [whole, cents] = Math.abs(value).toFixed(2).split('.')
  return (value < 0 ? '-R' : 'R') + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + '.' + cents
}

const monthKey = (date: Date): string =>
  date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0')

const shortDate = (iso: string): string =>
  new Date(iso + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

const monthName = (key: string): string =>
  new Date(key + '-01T00:00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

/** How many months back a date sits from this one; future dates clamp to zero. */
const monthsBack = (iso: string, now: Date): number => {
  const date = new Date(iso + 'T00:00:00')
  const back = (now.getFullYear() - date.getFullYear()) * 12 + now.getMonth() - date.getMonth()
  return Math.max(0, back)
}

export function BudgetScreen() {
  const { state, update } = usePet()
  const { notify } = useToast()
  const [offset, setOffset] = useState(0)
  const [showAll, setShowAll] = useState(false)
  const [category, setCategory] = useState('Food')
  const [amount, setAmount] = useState('')
  const [adding, setAdding] = useState(false)
  const [editingFood, setEditingFood] = useState(false)

  const now = new Date()
  const selected = new Date(now.getFullYear(), now.getMonth() - offset, 1)
  const key = monthKey(selected)
  const monthly = state.exp.filter((expense) => expense.date.startsWith(key))
  const total = monthly.reduce((sum, expense) => sum + expense.amt, 0)

  // Days to average over: only the days that have happened in the current month.
  const days = offset === 0 ? now.getDate() : new Date(selected.getFullYear(), selected.getMonth() + 1, 0).getDate()
  const perDay = total / Math.max(1, days)

  // Any category saved by an older build still gets a row, in the fallback colour.
  const split = [
    ...CATEGORIES,
    ...[...new Set(monthly.map((expense) => expense.cat))]
      .filter((name) => !CATEGORIES.some((category) => category.name === name))
      .map((name) => ({ name, colour: OTHER_COLOUR })),
  ]
    .map((entry) => {
      const spent = monthly
        .filter((expense) => expense.cat === entry.name)
        .reduce((sum, expense) => sum + expense.amt, 0)
      return { ...entry, spent, share: total > 0 ? spent / total : 0 }
    })
    .filter((entry) => entry.spent > 0)
    .sort((a, b) => b.spent - a.spent)

  const expenses = monthly.sort((a, b) => b.date.localeCompare(a.date))
  const visible = showAll ? expenses : expenses.slice(0, PAGE)

  const food = state.food
  const foodPrices = RETAILERS.map((retailer) => ({
    retailer,
    price: Number(food.prices[retailer]) || 0,
  }))
    .filter((entry) => entry.price > 0)
    .sort((a, b) => a.price - b.price)

  let restock: ReactNode = null
  if (food.kg && food.g && food.start && Number(food.g) > 0) {
    const daysLeft = Math.floor((Number(food.kg) * 1000) / Number(food.g))
    const end = ymd(new Date(new Date(food.start + 'T00:00:00').getTime() + daysLeft * 864e5))
    const left = dleft(end)
    restock = (
      <div className="restock">
        <div>
          <b>Runs out {fmt(end)}</b>
          <small>{left < 0 ? 'Time to restock' : left + ' days of food left'}</small>
        </div>
        <Tag warn={left < 0}>{left < 0 ? 'Restock now' : 'On track'}</Tag>
      </div>
    )
  }

  const addExpense = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const value = parseFloat(formText(data, 'amount'))
    if (!(value > 0)) {
      notify('Enter an amount above zero')
      return
    }
    const date = formText(data, 'date') || today()
    update((draft) => {
      draft.exp.push({
        id: Date.now(),
        cat: category,
        amt: value,
        date,
        note: formText(data, 'note').trim(),
      })
    })
    form.reset()
    // form.reset() empties the date field, so restore today for the next entry.
    const dateField = form.elements.namedItem('date')
    if (dateField instanceof HTMLInputElement) dateField.value = today()
    setAmount('')
    setShowAll(false)
    // Show the month the expense landed in, so the total above matches the entry.
    setOffset(monthsBack(date, now))
    setAdding(false)
    notify('Expense added')
  }

  const remove = (expense: Expense) => {
    update((draft) => {
      draft.exp = draft.exp.filter((item) => item.id !== expense.id)
    })
    notify(rand(expense.amt) + ' ' + expense.cat.toLowerCase() + ' removed', {
      label: 'Undo',
      run: () => update((draft) => { draft.exp.push(expense) }),
    })
  }

  const saveFood = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    update((draft) => {
      draft.food = {
        brand: formText(data, 'brand'),
        kg: formText(data, 'kg'),
        g: formText(data, 'g'),
        start: formText(data, 'start'),
        prices: Object.fromEntries(
          RETAILERS.map((retailer, index) => [retailer, formText(data, 'price' + index)]),
        ),
      }
    })
    setEditingFood(false)
    notify('Food plan saved')
  }

  return (
    <>
      <SectionTitle>Budget</SectionTitle>

      <Card>
        <div className="month-nav">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => {
              setShowAll(false)
              setOffset(offset + 1)
            }}
          >
            ‹
          </button>
          <b>{monthName(key)}</b>
          <button
            type="button"
            aria-label="Next month"
            disabled={offset === 0}
            onClick={() => {
              setShowAll(false)
              setOffset(Math.max(0, offset - 1))
            }}
          >
            ›
          </button>
        </div>

        <div className="total-line">
          <b>{rand(total)}</b>
          {offset === 0 && total > 0 && <Tag>{rand(perDay)} / day</Tag>}
        </div>
        <Note>
          {monthly.length === 0
            ? 'Nothing logged in ' + monthName(key) + ' yet.'
            : monthly.length + (monthly.length === 1 ? ' expense' : ' expenses') +
              ' · about ' + rand(perDay) + ' a day'}
        </Note>

        {split.length > 0 && (
          <div className="cat-split">
            {split.map((entry) => (
              <div className="cat-row" key={entry.name}>
                <i className="cat-dot" style={{ background: entry.colour }} aria-hidden="true" />
                <span className="cat-name">{entry.name}</span>
                <span className="cat-amt">
                  {rand(entry.spent)}
                  <span className="cat-pct"> · {Math.round(entry.share * 100)}%</span>
                </span>
                <span className="cat-track">
                  <span
                    className="cat-fill"
                    style={{
                      background: entry.colour,
                      width: Math.max(4, Math.round(entry.share * 100)) + '%',
                    }}
                  />
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <FormCard id="add-expense" title="Add an expense" action="Add" open={adding} onOpen={() => setAdding(true)}>
        <form onSubmit={addExpense}>
          <div className="chips" role="group" aria-label="Category">
            {CATEGORIES.map((option) => (
              <button
                key={option.name}
                type="button"
                aria-pressed={category === option.name}
                onClick={() => setCategory(option.name)}
              >
                <i style={{ background: option.colour }} aria-hidden="true" />
                {option.name}
              </button>
            ))}
          </div>
          <div className="grid" style={{ marginTop: 8 }}>
            <Field label="Amount (R)">
              <Input
                name="amount"
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                placeholder="0.00"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </Field>
            <Field label="Date">
              <Input name="date" type="date" defaultValue={today()} />
            </Field>
          </div>
          <Field label="Note (optional)">
            <Input name="note" placeholder="12 kg food, annual booster…" />
          </Field>
          <FormActions onCancel={() => setAdding(false)}>
            <Button type="submit" disabled={!(parseFloat(amount) > 0)}>
              Add {category.toLowerCase()} expense
            </Button>
          </FormActions>
        </form>
      </FormCard>

      <SectionTitle>Expenses</SectionTitle>
      <Card>
        {expenses.length === 0 ? (
          <div className="exp-empty">
            <Empty
              icon="wallet"
              title={state.exp.length === 0 ? 'No expenses yet' : 'Nothing in ' + monthName(key)}
              hint={
                state.exp.length === 0
                  ? 'Log food, vet or grooming costs and the monthly split above fills in.'
                  : 'Use the arrows above to look at another month, or add an expense.'
              }
              action={
                <Button
                  type="button"
                  onClick={() => {
                    setAdding(true)
                    document
                      .getElementById('add-expense')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                  }}
                >
                  Add an expense
                </Button>
              }
            />
          </div>
        ) : (
          <div className="exp">
            {visible.map((expense) => (
              <div className="exp-row" key={expense.id}>
                <i className="cat-dot" style={{ background: catColour(expense.cat) }} aria-hidden="true" />
                <span className="exp-main">
                  <b>{expense.note || expense.cat}</b>
                  <span>
                    {expense.note ? expense.cat + ' · ' : ''}
                    {shortDate(expense.date)}
                  </span>
                </span>
                <span className="exp-amt">{rand(expense.amt)}</span>
                <button
                  type="button"
                  aria-label={'Remove ' + expense.cat + ' expense of ' + rand(expense.amt)}
                  onClick={() => remove(expense)}
                >
                  <Icon name="trash" size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
        {expenses.length > PAGE && (
          <div className="cart-actions">
            <Button variant="ghost" type="button" onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Show recent only' : 'Show all ' + expenses.length + ' in ' + monthName(key)}
            </Button>
          </div>
        )}
      </Card>

      <SectionTitle>Food restock &amp; prices</SectionTitle>
      <FormCard
        // Food is the one pet-level part of this screen; name it so a household
        // with two pets knows whose bag is being planned.
        title={state.pet.name.trim() ? state.pet.name + '’s food plan' : 'Your food plan'}
        action={food.brand || food.kg ? 'Edit' : 'Add'}
        open={editingFood}
        onOpen={() => setEditingFood(true)}
        summary={
          <>
            <div className="v" style={{ fontSize: 14 }}>
              {food.brand || 'Brand not set'}
            </div>
            <Note>
              {[
                food.kg ? food.kg + ' kg bag' : null,
                food.g ? food.g + ' g a day' : null,
                food.start ? 'Opened ' + fmt(food.start) : null,
              ]
                .filter(Boolean)
                .join(' · ') || 'Add the bag size and daily portion to track when food runs out.'}
            </Note>
            {restock}
            {foodPrices.length > 0 && (
              <>
                <div className="k" style={{ marginTop: 12 }}>
                  Prices for this bag
                </div>
                <div className="price-list">
                  {foodPrices.map((entry, index) => (
                    <div
                      className={'price-row' + (index === 0 ? ' best' : '')}
                      key={entry.retailer}
                    >
                      <span>
                        {entry.retailer}
                        {index === 0 && <Tag>Cheapest</Tag>}
                      </span>
                      <b>{rand(entry.price)}</b>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        }
      >
        <form onSubmit={saveFood}>
          <Field label="Brand">
            <Input name="brand" defaultValue={food.brand ?? ''} placeholder="Hill's Science Plan" />
          </Field>
          <div className="grid">
            <Field label="Bag size (kg)">
              <Input name="kg" type="number" step="0.1" inputMode="decimal" defaultValue={food.kg ?? ''} />
            </Field>
            <Field label="Daily portion (g)">
              <Input name="g" type="number" step="1" inputMode="numeric" defaultValue={food.g ?? ''} />
            </Field>
          </div>
          <Field label="Bag opened on">
            <Input name="start" type="date" defaultValue={food.start ?? ''} />
          </Field>
          <div className="k" style={{ marginTop: 12 }}>
            Prices for this bag
          </div>
          <div className="grid">
            {RETAILERS.map((retailer, index) => (
              <Field label={retailer} key={retailer}>
                <Input
                  name={'price' + index}
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  placeholder="—"
                  defaultValue={food.prices[retailer] ?? ''}
                />
              </Field>
            ))}
          </div>

          <FormActions onCancel={() => setEditingFood(false)}>
            <Button type="submit">Save food plan</Button>
          </FormActions>
        </form>
      </FormCard>
    </>
  )
}
