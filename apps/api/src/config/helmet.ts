/**
 * Configuração segura do Helmet
 * Helmet ajuda a proteger a aplicação definindo headers HTTP
 */
import { HelmetOptions } from "helmet";

export const helmetConfig: HelmetOptions = {
  // Previne clickjacking
  frameguard: {
    action: "deny"
  },
  
  // Define X-Content-Type-Options: nosniff (previne MIME sniffing)
  noSniff: true,
  
  // Define X-XSS-Protection (previne XSS em navegadores antigos)
  xssFilter: true,
  
  // Content Security Policy - muito importante
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https:"],
      fontSrc: ["'self'", "data:"],
      connectSrc: ["'self'"],
      frameSrc: ["'none'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      childSrc: ["'none'"]
    }
  },
  
  // Controla referrer headers
  referrerPolicy: {
    policy: "strict-origin-when-cross-origin"
  },
  
  // Desabilita X-Powered-By (não revela stack)
  hidePoweredBy: true,
  
  // HSTS (HTTP Strict Transport Security)
  hsts: {
    maxAge: 31536000, // 1 ano
    includeSubDomains: true,
    preload: true
  },
  
  // Previne envenenamento de DNS
  dnsPrefetchControl: {
    allow: false
  },
  
  // Desabilita preload de DNS
  permittedCrossDomainPolicies: false,
  
  // Controla acesso a features do navegador
  featurePolicy: {
    accelerometer: ["'none'"],
    camera: ["'none'"],
    documentDomain: ["'none'"],
    encryptedMedia: ["'none'"],
    fullscreen: ["'none'"],
    geolocation: ["'none'"],
    gyroscope: ["'none'"],
    magnetometer: ["'none'"],
    microphone: ["'none'"],
    midi: ["'none'"],
    payment: ["'none'"],
    picture: ["'none'"],
    publicKeyCredentialsGet: ["'none'"],
    syncXhr: ["'none'"],
    usb: ["'none'"],
    vr: ["'none'"]
  }
};
