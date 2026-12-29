import { useState } from 'react';
import { text } from '../../game/content/de.ts';
import type { Appearance } from '../../game/core/state.ts';
import { Cat, Portrait } from '../cat.tsx';
import { Choices, Toggle } from '../parts.tsx';
import type { CatView } from '../ports.ts';
import { POSES, VIEWS } from '../ports.ts';
import { lookText } from './look.ts';

export interface PreviewView extends CatView {
  actualSize: boolean;
}

export function usePreviewView() {
  return useState<PreviewView>({ pose: 'idle', direction: 'east', actualSize: false });
}

export function PreviewStage({ look, view }: { look: Appearance; view: PreviewView }) {
  const coat = `${lookText('baseColor', look.baseColor)}, ${lookText('pattern', look.pattern)}`;
  return (
    <div className="stage-floor">
      <Cat
        look={look}
        pose={view.pose}
        direction={view.direction}
        moving
        className={view.actualSize ? 'cat actual' : 'cat'}
        label={`${text('creator.preview')}: ${coat}`}
      />
      <Portrait look={look} label={text('creator.portrait')} />
    </div>
  );
}

export function PreviewControls({
  view,
  onChange,
}: {
  view: PreviewView;
  onChange: (view: PreviewView) => void;
}) {
  return (
    <div className="preview-controls">
      <Choices
        legend={text('creator.view')}
        choices={VIEWS.map((value) => ({ value, label: text(`creator.view.${value}`) }))}
        value={view.direction}
        onChange={(direction) => {
          onChange({ ...view, direction });
        }}
      />
      <Choices
        legend={text('creator.pose')}
        choices={POSES.map((value) => ({ value, label: text(`creator.pose.${value}`) }))}
        value={view.pose}
        onChange={(pose) => {
          onChange({ ...view, pose });
        }}
      />
      <Toggle
        label={text('creator.actualSize')}
        checked={view.actualSize}
        onChange={(actualSize) => {
          onChange({ ...view, actualSize });
        }}
      />
    </div>
  );
}
