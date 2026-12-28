import { getImageProps } from "next/image";

type Shot = { src: string; width: number; height: number };
type Props = { alt: string; wide: Shot; phone: Shot; sizes: string; eager?: boolean };

/** A screenshot of a demo case. Phones get the phone layout, so the text in it stays readable. */
export function ProductShot({ alt, wide, phone, sizes, eager }: Props) {
  const { props: wideProps } = getImageProps({ ...wide, alt, sizes });
  const { props: phoneProps } = getImageProps({ ...phone, alt, sizes: "100vw", loading: eager ? "eager" : "lazy" });
  return (
    <picture>
      <source
        media="(min-width: 640px)"
        srcSet={wideProps.srcSet}
        sizes={wideProps.sizes}
        width={wide.width}
        height={wide.height}
      />
      <img {...phoneProps} alt={alt} className="landing-shot" />
    </picture>
  );
}
