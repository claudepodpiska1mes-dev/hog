import './Parchment.css';

export default function Parchment({ children, className = '', ...props }) {
  return (
    <div className={['parchment', className].filter(Boolean).join(' ')} {...props}>
      {children}
    </div>
  );
}
