import { Fragment } from 'react';
import { Atlas, FilterMode, MipmapMode, Skia, useImage } from '@shopify/react-native-skia';
import { HERO_ASSETS, HERO_FRAME_LIST, type HeroFolder, type HeroFrame } from './heroAssets';

const SAMPLING = { filter: FilterMode.Nearest, mipmap: MipmapMode.None };

function PreloadFrame({ source }: { source: number }) {
  useImage(source);
  return null;
}

export default function HeroCharacter({
  folder,
  frame,
  x,
  y,
  width,
  height,
  flipX,
}: {
  folder: HeroFolder;
  frame: HeroFrame;
  x: number;
  y: number;
  width: number;
  height: number;
  flipX: boolean;
}) {
  const assets = HERO_ASSETS[folder];
  const image = useImage(assets[frame]);
  const scale = image ? height / image.height() : 1;
  const renderedWidth = image ? image.width() * scale : width;
  const left = x + (width - renderedWidth) / 2;
  return (
    <Fragment>
      {HERO_FRAME_LIST.map((name) => (
        <PreloadFrame key={`${folder}-${name}`} source={assets[name]} />
      ))}
      {image && (
        <Atlas
          image={image}
          sprites={[Skia.XYWHRect(0, 0, image.width(), image.height())]}
          transforms={[
            Skia.RSXform(
              flipX ? -scale : scale,
              0,
              flipX ? left + renderedWidth : left,
              y + height - image.height() * scale,
            ),
          ]}
          sampling={SAMPLING}
        />
      )}
    </Fragment>
  );
}
