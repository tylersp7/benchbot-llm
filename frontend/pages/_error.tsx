import NextErrorComponent from "next/error";
import type { NextPageContext } from "next";
import * as Sentry from "@sentry/nextjs";

const CustomErrorComponent = (props: { statusCode: number }) => {
  return <NextErrorComponent statusCode={props.statusCode} />;
};

CustomErrorComponent.getInitialProps = async (contextData: NextPageContext) => {
  const errorInitialProps =
    await NextErrorComponent.getInitialProps(contextData);

  const { res, err, asPath } = contextData;

  if (res?.statusCode === 404) {
    return errorInitialProps;
  }

  if (err) {
    await Sentry.captureException(err);
    await Sentry.flush(2000);
    return errorInitialProps;
  }

  await Sentry.captureException(
    new Error(`_error.tsx missing error data at path: ${asPath}`)
  );
  await Sentry.flush(2000);

  return errorInitialProps;
};

export default CustomErrorComponent;
