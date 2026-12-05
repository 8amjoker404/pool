import { useState } from 'react'
import { Link } from 'react-router-dom'
import styles from './HeroBanner.module.css'

const slides = [
  { key: 'premier', eyebrow: 'THE WEPOOL MARKETPLACE', title: 'Every match has a story.', copy: 'Find your pool, choose an outcome, and follow the action together.' },
  { key: 'nba', eyebrow: 'LIVE WITH THE CROWD', title: 'Make every moment count.', copy: 'Explore community pools across the sports and events you care about.' },
  { key: 'community', eyebrow: 'YOUR POOL, YOUR CALL', title: 'Back your prediction.', copy: 'Join open pools with clear entry amounts, schedules, and results.' },
]

export default function HeroBanner() {
  const [activeIndex, setActiveIndex] = useState(0)

  return (
    <section className={styles.banner} aria-label="Hero banner">
      <div
        className={`${styles.image} ${styles[`variant_${slides[activeIndex].key}`]}`}
      >
        <div className={styles.copy}>
          <span className={styles.eyebrow}>{slides[activeIndex].eyebrow}</span>
          <h1>{slides[activeIndex].title}</h1>
          <p>{slides[activeIndex].copy}</p>
          <Link className={styles.cta} to="/signup">Get started <span aria-hidden="true">↗</span></Link>
        </div>
        <div className={styles.orbit} aria-hidden="true"><span>W</span></div>
      </div>
      <div className={styles.dots} aria-label="Choose featured message">
        {slides.map((slide, index) => (
          <button
            key={slide.key}
            type="button"
            className={index === activeIndex ? styles.dotActive : styles.dot}
            onClick={() => setActiveIndex(index)}
            aria-pressed={index === activeIndex}
            aria-label={`Go to slide ${index + 1}`}
          />
        ))}
      </div>
    </section>
  )
}
