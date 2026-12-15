import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getProducto, getRelacionados } from '@/web/lib/api/catalogo';
import ProductoView from '@/web/modules/producto/ProductoView';
import { SITE } from '@/web/config/site';

export default function ProductoPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [product, setProduct] = useState(null);
  const [recomendados, setRecomendados] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    window.scrollTo({ top: 0, behavior: 'instant' });
    setLoading(true);
    Promise.allSettled([getProducto(id), getRelacionados(id)]).then(
      ([productResult, recomendadosResult]) => {
        const prod = productResult.status === 'fulfilled' ? productResult.value : null;
        if (!prod) {
          navigate('/catalogo', { replace: true });
          return;
        }
        setProduct(prod);
        setRecomendados(recomendadosResult.status === 'fulfilled' ? recomendadosResult.value || [] : []);
        setLoading(false);
      }
    );
  }, [id, navigate]);

  useEffect(() => {
    if (product?.nombre) {
      const cat = product.categoria ? `${product.categoria} - ` : '';
      document.title = `${product.nombre} | ${cat}American Gianna - Gianna Moda`;
    }
  }, [product]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 rounded-full border-2 border-cobre border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <>
      <title>{product ? `${product.nombre} | Gianna` : 'Gianna'}</title>
      <meta name="description" content={product?.descripcion || `${product?.nombre} disponible en ${SITE.nombre}.`} />
      <ProductoView product={product} recomendados={recomendados} />
    </>
  );
}
