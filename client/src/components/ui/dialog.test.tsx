import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Dialog, DialogTitle } from './dialog';

const box = () => screen.getByText('Title').parentElement as HTMLElement;

describe('Dialog size', () => {
  it('makes data entry dialogs 80% of the screen width and height by default', () => {
    render(
      <Dialog open onOpenChange={() => {}}>
        <DialogTitle>Title</DialogTitle>
      </Dialog>,
    );
    expect(box()).toHaveAttribute('data-size', 'form');
    expect(box()).toHaveClass('w-[80vw]', 'h-[80dvh]', 'max-w-none');
  });

  it('keeps confirmation dialogs small', () => {
    render(
      <Dialog size="confirmation" open onOpenChange={() => {}}>
        <DialogTitle>Title</DialogTitle>
      </Dialog>,
    );
    expect(box()).toHaveAttribute('data-size', 'confirmation');
    expect(box()).toHaveClass('max-w-lg');
    expect(box()).not.toHaveClass('w-[80vw]');
  });
});
