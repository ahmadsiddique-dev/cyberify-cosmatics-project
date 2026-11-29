import { createElement, type ReactElement } from "react";
import {
    Body,
    Container,
    Head,
    Heading,
    Hr,
    Html,
    Preview,
    Section,
    Text,
} from "react-email";

import type { OtpPurpose } from "../lib/emailOtp.ts";

interface OtpEmailProps {
    code: string;
    purpose: OtpPurpose;
    expiresInMinutes: number;
}

const purposeText: Record<OtpPurpose, string> = {
    signup: "verify your email address",
    login: "complete your sign-in",
    email_change: "confirm your new email address",
    password_reset: "reset your password",
};

const styles = {
    body: {
        backgroundColor: "#f5f4f1",
        color: "#252522",
        fontFamily: "Arial, Helvetica, sans-serif",
        margin: "0",
        padding: "32px 16px",
    },
    container: {
        backgroundColor: "#ffffff",
        border: "1px solid #e8e6e1",
        borderRadius: "16px",
        margin: "0 auto",
        maxWidth: "520px",
        padding: "36px 32px",
    },
    brand: {
        color: "#68685f",
        fontSize: "13px",
        fontWeight: "700",
        letterSpacing: "2px",
        margin: "0 0 28px",
        textTransform: "uppercase" as const,
    },
    heading: {
        color: "#252522",
        fontSize: "25px",
        fontWeight: "700",
        lineHeight: "1.3",
        margin: "0 0 12px",
    },
    bodyText: {
        color: "#55554f",
        fontSize: "16px",
        lineHeight: "1.6",
        margin: "0",
    },
    codeSection: {
        backgroundColor: "#f5f4f1",
        borderRadius: "12px",
        margin: "28px 0 20px",
        padding: "20px 16px",
        textAlign: "center" as const,
    },
    code: {
        color: "#252522",
        fontFamily: "Courier New, monospace",
        fontSize: "34px",
        fontWeight: "700",
        letterSpacing: "8px",
        lineHeight: "1.2",
        margin: "0",
    },
    expiry: {
        color: "#55554f",
        fontSize: "14px",
        lineHeight: "1.5",
        margin: "0",
    },
    divider: {
        borderColor: "#e8e6e1",
        borderStyle: "solid" as const,
        margin: "28px 0 20px",
    },
    footer: {
        color: "#77776f",
        fontSize: "13px",
        lineHeight: "1.6",
        margin: "0",
    },
};

export function OtpEmail({
    code,
    purpose,
    expiresInMinutes,
}: OtpEmailProps): ReactElement {
    const action = purposeText[purpose];

    return createElement(
        Html,
        { lang: "en" },
        createElement(Head),
        createElement(
            Body,
            { style: styles.body },
            createElement(
                Preview,
                null,
                `Your Skin Care code to ${action}. Expires in ${expiresInMinutes} minutes.`
            ),
            createElement(
                Container,
                { style: styles.container },
                createElement(Text, { style: styles.brand }, "Skin Care"),
                createElement(
                    Heading,
                    { style: styles.heading },
                    "Your verification code"
                ),
                createElement(
                    Text,
                    { style: styles.bodyText },
                    `Use this code to ${action}.`
                ),
                createElement(
                    Section,
                    { style: styles.codeSection },
                    createElement(Text, { style: styles.code }, code)
                ),
                createElement(
                    Text,
                    { style: styles.expiry },
                    `This code expires in ${expiresInMinutes} minutes.`
                ),
                createElement(Hr, { style: styles.divider }),
                createElement(
                    Text,
                    { style: styles.footer },
                    "Never share this code with anyone. If you did not request it, you can safely ignore this email."
                )
            )
        )
    );
}
