import type { ComponentPropsWithoutRef, ReactNode } from 'react';

type Props =
    | ({ component: 'form'; children: ReactNode } & ComponentPropsWithoutRef<'form'>)
    | ({ component?: 'section'; children: ReactNode } & ComponentPropsWithoutRef<'section'>);

export default function Container(props: Props) {
    const base = 'bg-white h-full rounded-xl flex flex-col gap-4 p-4 w-2/3';
    if (props.component === 'form') {
        const { component: Component, className = '', ...formProps } = props;
        return <Component className={base + ' ' + className} {...formProps} />;
    }
    const { component: Component = 'section', className = '', ...sectionProps } = props;
    return <Component className={base + ' ' + className} {...sectionProps} />;
}
