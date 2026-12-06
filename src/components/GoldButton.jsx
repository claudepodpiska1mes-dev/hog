import './GoldButton.css';

export default function GoldButton({ variant = 'primary', as: Component = 'button', className = '', ...props }) {
  const classes = ['gold-button', `gold-button--${variant}`, className].filter(Boolean).join(' ');
  return <Component className={classes} {...props} />;
}
