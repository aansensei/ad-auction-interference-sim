import { button as MotionButton } from 'motion/react-m';
import type { ComponentProps } from 'react';
import { useReducedMotion } from 'motion/react';
import { press, settle } from '../motion/springs';

type Props = Pick<ComponentProps<'button'>, 'children' | 'className' | 'onClick' | 'type' | 'disabled' | 'aria-label'> & { buttonRef?: React.Ref<HTMLButtonElement> };
export default function PressButton({ className = '', buttonRef, ...props }: Props) {
  const reduced = useReducedMotion();
  return <MotionButton {...props} ref={buttonRef} className={'button press ' + className} whileTap={reduced ? undefined : { scale: .96, transition: press }} transition={settle} />;
}

