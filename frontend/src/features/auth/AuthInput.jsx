import { Eye, EyeOff } from 'lucide-react';
import { forwardRef, useState } from 'react';
import { Input } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

/** Input with a leading icon that lights up on focus; password inputs get a show/hide toggle. */
export const AuthInput = forwardRef(({ icon: Icon, type = 'text', className, ...props }, ref) => {
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';
  return (
    <div className="relative">
      <Input ref={ref} type={isPassword && visible ? 'text' : type} className={cn('peer h-9 pl-9', isPassword && 'pr-10', className)} {...props} />
      <Icon aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle transition-colors peer-focus:text-primary" />
      {isPassword && (
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="absolute right-1 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-subtle transition-colors hover:bg-elevated hover:text-foreground"
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      )}
    </div>
  );
});
AuthInput.displayName = 'AuthInput';
