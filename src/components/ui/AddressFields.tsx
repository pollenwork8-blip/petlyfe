import { useId, useState } from 'react'
import type { Address } from '../../types'
import { allSuburbs, citiesIn, PROVINCES, suburbsIn } from '../../lib/places'
import { Field, Input } from './Field'

const OTHER = '__other__'

type AddressFieldsProps = {
  value: Address
  onChange: (next: Address) => void
}

/**
 * The home address, chosen part by part. Province and city are lists, and a
 * known city offers its suburbs too. A place that is not in the list can still
 * be typed, so no one is stuck when their town or estate is missing.
 */
export function AddressFields({ value, onChange }: AddressFieldsProps) {
  const provinceList =
    value.province && !PROVINCES.includes(value.province) ? [...PROVINCES, value.province] : PROVINCES
  const cities = citiesIn(value.province)
  const cityList = value.city && !cities.includes(value.city) ? [...cities, value.city] : cities
  const suburbs = suburbsIn(value.city)
  const suburbList = value.suburb && !suburbs.includes(value.suburb) ? [...suburbs, value.suburb] : suburbs

  const [cityOther, setCityOther] = useState(() => Boolean(value.city) && !citiesIn(value.province).includes(value.city))
  const [suburbOther, setSuburbOther] = useState(
    () =>
      suburbsIn(value.city).length > 0 &&
      Boolean(value.suburb) &&
      !suburbsIn(value.city).includes(value.suburb),
  )

  const changeProvince = (province: string) => {
    setCityOther(false)
    setSuburbOther(false)
    onChange({ ...value, province, city: '', suburb: '' })
  }

  const changeCity = (city: string) => {
    if (city === OTHER) {
      setCityOther(true)
      setSuburbOther(false)
      onChange({ ...value, city: '', suburb: '' })
      return
    }
    setCityOther(false)
    setSuburbOther(false)
    onChange({ ...value, city, suburb: '' })
  }

  const changeSuburb = (suburb: string) => {
    if (suburb === OTHER) {
      setSuburbOther(true)
      onChange({ ...value, suburb: '' })
      return
    }
    setSuburbOther(false)
    onChange({ ...value, suburb })
  }

  const showSuburbSelect = suburbs.length > 0

  return (
    <>
      <Field label="Street address">
        <Input
          name="street"
          value={value.street}
          onChange={(event) => onChange({ ...value, street: event.target.value })}
          placeholder="14 Elm Street"
          autoComplete="address-line1"
        />
      </Field>

      <div className="grid">
        <Field label="Province">
          <select
            name="province"
            value={value.province}
            onChange={(event) => changeProvince(event.target.value)}
            autoComplete="address-level1"
          >
            <option value="">Choose province</option>
            {provinceList.map((province) => (
              <option key={province} value={province}>
                {province}
              </option>
            ))}
          </select>
        </Field>
        <Field label="City / town">
          <select
            name="city"
            value={cityOther ? OTHER : value.city}
            onChange={(event) => changeCity(event.target.value)}
            disabled={!value.province && !cityOther}
            autoComplete="address-level2"
          >
            <option value="">{value.province ? 'Choose city' : 'Choose province first'}</option>
            {cityList.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
            <option value={OTHER}>Other city / town…</option>
          </select>
        </Field>
      </div>
      {cityOther && (
        <Field label="Type your city / town">
          <Input
            name="city-custom"
            value={value.city}
            onChange={(event) => onChange({ ...value, city: event.target.value })}
            placeholder="e.g. Hartbeespoort"
            autoComplete="address-level2"
          />
        </Field>
      )}

      <div className="grid">
        <Field label="Suburb">
          {showSuburbSelect ? (
            <select
              name="suburb"
              value={suburbOther ? OTHER : value.suburb}
              onChange={(event) => changeSuburb(event.target.value)}
              autoComplete="address-line2"
            >
              <option value="">Choose suburb</option>
              {suburbList.map((suburb) => (
                <option key={suburb} value={suburb}>
                  {suburb}
                </option>
              ))}
              <option value={OTHER}>Other suburb…</option>
            </select>
          ) : (
            <Input
              name="suburb"
              value={value.suburb}
              onChange={(event) => onChange({ ...value, suburb: event.target.value })}
              placeholder="e.g. Bryanston"
              autoComplete="address-line2"
            />
          )}
        </Field>
        <Field label="Postal code">
          <Input
            name="postal"
            value={value.postal}
            onChange={(event) => onChange({ ...value, postal: event.target.value })}
            placeholder="2191"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={10}
          />
        </Field>
      </div>
      {showSuburbSelect && suburbOther && (
        <Field label="Type your suburb">
          <Input
            name="suburb-custom"
            value={value.suburb}
            onChange={(event) => onChange({ ...value, suburb: event.target.value })}
            placeholder="e.g. Kameeldrift"
            autoComplete="address-line2"
          />
        </Field>
      )}
    </>
  )
}

type PlaceFieldProps = {
  name: string
  label?: string
  defaultValue?: string
  value?: string
  onChange?: (value: string) => void
  placeholder?: string
  autoComplete?: string
}

/**
 * A single suburb or area field with the known suburbs as suggestions. Typing
 * still works, so an unusual estate or farm name is accepted.
 */
export function PlaceField({
  name,
  label = 'Suburb',
  defaultValue = '',
  value,
  onChange,
  placeholder = 'Start typing your suburb',
  autoComplete = 'address-line2',
}: PlaceFieldProps) {
  const id = useId().replace(/:/g, '')
  const listId = 'places-' + id
  const controlled = value !== undefined
  return (
    <Field label={label}>
      <Input
        name={name}
        list={listId}
        value={controlled ? value : undefined}
        defaultValue={controlled ? undefined : defaultValue}
        onChange={
          controlled && onChange
            ? (event) => onChange(event.target.value)
            : undefined
        }
        placeholder={placeholder}
        autoComplete={autoComplete}
      />
      <datalist id={listId}>
        {allSuburbs().map((suburb) => (
          <option key={suburb} value={suburb} />
        ))}
      </datalist>
    </Field>
  )
}
