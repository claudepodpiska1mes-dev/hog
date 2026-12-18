import './GoldButton.css';

export default function GoldButton({ variant = 'primary', size = 'md', as: Component = 'button', className = '', ...props }) {
  const classes = ['gold-button', `gold-button--${variant}`, `gold-button--${size}`, className].filter(Boolean).join(' ');
  return <Component className={classes} {...props} />;
}
